"""Regression tests for the production watchdog with isolated state and fake restart."""
import datetime
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

WATCHDOG = Path('/opt/data/scripts/gateway-health-watchdog.sh')


class WatchdogRestartSafety(unittest.TestCase):
    def test_one_bad_adapter_cannot_restart_healthy_gateway(self):
        with tempfile.TemporaryDirectory(dir='/opt/data/cache/scratch') as td:
            root = Path(td)
            now = int(datetime.datetime.now(datetime.timezone.utc).timestamp())
            snapshot = {'updated_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                        'platforms': {'email': {'state': 'retrying', 'error_code': 'email_imap_connect_error'},
                                      'telegram': {'state': 'connected'}}}
            state = {'platforms': {'email': {'bad_since': now - 3600},
                                   'telegram': {'bad_since': None}}, 'restart_at': 0, 'stale': False}
            (root / 'gateway.json').write_text(json.dumps(snapshot))
            (root / 'previous.json').write_text(json.dumps(state))
            (root / 'db').touch()
            restart = root / 'fake_restart.sh'
            restart.write_text('#!/bin/sh\ntouch "' + str(root / 'RESTARTED') + '"\n')
            restart.chmod(0o700)
            script = WATCHDOG.read_text()
            for old, new in [('STATE=/opt/data/gateway_state.json', 'STATE=' + str(root / 'gateway.json')),
                             ('SCRATCH=/opt/data/cache/scratch', 'SCRATCH=' + str(root)),
                             ('SSTATE=$SCRATCH/gw-health-watchdog.state', 'SSTATE=' + str(root / 'previous.json')),
                             ('DB=/opt/data/state.db', 'DB=' + str(root / 'db')),
                             ('RESTART=/opt/data/scripts/gw-restart.sh', 'RESTART=' + str(restart))]:
                self.assertIn(old, script)
                script = script.replace(old, new, 1)
            fixture = root / 'watchdog.sh'
            fixture.write_text(script)
            run = subprocess.run(['/bin/sh', str(fixture)], capture_output=True, text=True, timeout=20)
            self.assertEqual(run.returncode, 0, run.stderr)
            self.assertFalse((root / 'RESTARTED').exists(), 'bad email restarted a healthy gateway')
            self.assertNotIn('Auto-restarted', run.stdout)

    def test_old_process_platform_is_reported_as_stale_not_current_failure(self):
        with tempfile.TemporaryDirectory(dir='/opt/data/cache/scratch') as td:
            root = Path(td)
            now = int(datetime.datetime.now(datetime.timezone.utc).timestamp())
            snapshot = {'pid': 100, 'updated_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                        'platforms': {'email': {'state': 'retrying', 'writer_pid': 99}}}
            prior = {'platforms': {'email': {'bad_since': now - 3600}}, 'stale': False}
            (root / 'gateway.json').write_text(json.dumps(snapshot))
            (root / 'previous.json').write_text(json.dumps(prior))
            (root / 'db').touch()
            script = WATCHDOG.read_text()
            for old, new in [('STATE=/opt/data/gateway_state.json', 'STATE=' + str(root / 'gateway.json')),
                             ('SCRATCH=/opt/data/cache/scratch', 'SCRATCH=' + str(root)),
                             ('SSTATE=$SCRATCH/gw-health-watchdog.state', 'SSTATE=' + str(root / 'previous.json')),
                             ('DB=/opt/data/state.db', 'DB=' + str(root / 'db'))]:
                script = script.replace(old, new, 1)
            fixture = root / 'watchdog.sh'
            fixture.write_text(script)
            result = subprocess.run(['/bin/sh', str(fixture)], capture_output=True, text=True, timeout=20)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertNotIn("unhealthy for", result.stdout)
            self.assertNotIn("recovered", result.stdout)
            self.assertIn('stale', result.stdout.lower())


if __name__ == '__main__':
    unittest.main()
