"""Regression tests for the production watchdog with isolated state and fake restart.

Runs against the repo copy of the watchdog when present (so it works off-box),
falling back to the deployed path. Log scanning is redirected to a throwaway
file via GW_WATCHDOG_LOGS, so a test run never reads production logs.
"""
import datetime
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

_CANDIDATES = [Path(__file__).with_name('gateway-health-watchdog.sh'),
               Path('/opt/data/scripts/gateway-health-watchdog.sh')]
WATCHDOG = next((p for p in _CANDIDATES if p.exists()), _CANDIDATES[-1])

SCRATCH_PARENT = '/opt/data/cache/scratch' if os.path.isdir('/opt/data/cache/scratch') else None


def _fixture(root):
    """Copy the watchdog into the temp root with every absolute path redirected."""
    script = WATCHDOG.read_text()
    restart = root / 'fake_restart.sh'
    restart.write_text('#!/bin/sh\ntouch "' + str(root / 'RESTARTED') + '"\n')
    restart.chmod(0o700)
    for old, new in [('STATE=/opt/data/gateway_state.json', 'STATE=' + str(root / 'gateway.json')),
                     ('SCRATCH=/opt/data/cache/scratch', 'SCRATCH=' + str(root)),
                     ('SSTATE=$SCRATCH/gw-health-watchdog.state', 'SSTATE=' + str(root / 'previous.json')),
                     ('DB=/opt/data/state.db', 'DB=' + str(root / 'db')),
                     ('RESTART=/opt/data/scripts/gw-restart.sh', 'RESTART=' + str(restart))]:
        assert old in script, f'watchdog no longer declares {old!r}; the harness cannot isolate it'
        script = script.replace(old, new, 1)
    fixture = root / 'watchdog.sh'
    fixture.write_text(script)
    (root / 'db').touch()
    return fixture

def _env(root, log_text='', tail_bytes=None):
    """Fixture env: the log scan reads a throwaway file, never the real logs."""
    log = root / 'gw.log'
    log.write_text(log_text)
    env = dict(os.environ, GW_WATCHDOG_LOGS=str(log))
    if tail_bytes:
        env['GW_WATCHDOG_TAIL_BYTES'] = str(tail_bytes)
    return env


def _stamp(offset_seconds=0):
    return (datetime.datetime.now() + datetime.timedelta(seconds=offset_seconds)).strftime('%Y-%m-%d %H:%M:%S')


def _healthy_snapshot(root, platforms=None):
    (root / 'gateway.json').write_text(json.dumps(
        {'updated_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
         'platforms': platforms or {}}))


class WatchdogRestartSafety(unittest.TestCase):
    def test_one_bad_adapter_cannot_restart_healthy_gateway(self):
        with tempfile.TemporaryDirectory(dir=SCRATCH_PARENT) as td:
            root = Path(td)
            now = int(datetime.datetime.now(datetime.timezone.utc).timestamp())
            snapshot = {'updated_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                        'platforms': {'email': {'state': 'retrying', 'error_code': 'email_imap_connect_error'},
                                      'telegram': {'state': 'connected'}}}
            state = {'platforms': {'email': {'bad_since': now - 3600},
                                   'telegram': {'bad_since': None}}, 'restart_at': 0, 'stale': False}
            (root / 'gateway.json').write_text(json.dumps(snapshot))
            (root / 'previous.json').write_text(json.dumps(state))
            fixture = _fixture(root)
            run = subprocess.run(['/bin/sh', str(fixture)], capture_output=True, text=True,
                                 timeout=20, env=_env(root))
            self.assertEqual(run.returncode, 0, run.stderr)
            self.assertFalse((root / 'RESTARTED').exists(), 'bad email restarted a healthy gateway')
            self.assertNotIn('Auto-restarted', run.stdout)

    def test_old_process_platform_is_reported_as_stale_not_current_failure(self):
        with tempfile.TemporaryDirectory(dir=SCRATCH_PARENT) as td:
            root = Path(td)
            now = int(datetime.datetime.now(datetime.timezone.utc).timestamp())
            snapshot = {'pid': 100, 'updated_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                        'platforms': {'email': {'state': 'retrying', 'writer_pid': 99}}}
            prior = {'platforms': {'email': {'bad_since': now - 3600}}, 'stale': False}
            (root / 'gateway.json').write_text(json.dumps(snapshot))
            (root / 'previous.json').write_text(json.dumps(prior))
            fixture = _fixture(root)
            result = subprocess.run(['/bin/sh', str(fixture)], capture_output=True, text=True,
                                    timeout=20, env=_env(root))
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertNotIn("unhealthy for", result.stdout)
            self.assertNotIn("recovered", result.stdout)
            self.assertIn('stale', result.stdout.lower())


class WatchdogLogSignatures(unittest.TestCase):
    """Hard delivery failures the platform snapshot reports as 'connected'."""

    def _run(self, root, log_text, previous=None, reset_state=True, tail_bytes=None):
        _healthy_snapshot(root)
        if reset_state:
            (root / 'previous.json').write_text(json.dumps(previous or {}))
        fixture = _fixture(root)
        return subprocess.run(['/bin/sh', str(fixture)], capture_output=True, text=True,
                              timeout=20, env=_env(root, log_text, tail_bytes))

    def test_hard_signatures_alert_once_and_network_noise_never_does(self):
        with tempfile.TemporaryDirectory(dir=SCRATCH_PARENT) as td:
            root = Path(td)
            log_text = (
                f'{_stamp()},317 ERROR hermes_plugins.platforms__discord.runtime: Error handling message: not_found\n'
                f'{_stamp()},295 WARNING gateway.run: discord has been failing/reconnecting continuously for 14.4 hours '
                f'(1 attempts) - flagging NEEDS_ATTENTION.\n'
                f'{_stamp()},101 WARNING hermes_plugins.platforms__telegram.adapter: [Telegram] Telegram network error: '
                f'ConnectTimeout(500, "Read timed out")\n'
            )
            first = self._run(root, log_text)
            self.assertEqual(first.returncode, 0, first.stderr)
            self.assertIn('inbound_refused', first.stdout)
            self.assertIn('reconnect_loop', first.stdout)
            self.assertNotIn('send_refused', first.stdout, 'no send failure in this log')
            self.assertNotIn('ConnectTimeout', first.stdout, 'network noise must not alert')
            second = self._run(root, log_text, reset_state=False)
            self.assertEqual(second.returncode, 0, second.stderr)
            self.assertEqual(second.stdout.strip(), '', 'signature alerts must fire once, not every run')

    def test_send_refusal_signature_is_detected(self):
        with tempfile.TemporaryDirectory(dir=SCRATCH_PARENT) as td:
            root = Path(td)
            log_text = (f'{_stamp()},500 ERROR gateway.run: Failed to send Telegram message: '
                        f'Not enough rights to send text messages to the chat\n')
            run = self._run(root, log_text)
            self.assertIn('send_refused', run.stdout)

    def test_signature_outside_the_window_is_ignored(self):
        with tempfile.TemporaryDirectory(dir=SCRATCH_PARENT) as td:
            root = Path(td)
            log_text = (f'{_stamp(-7200)},317 ERROR hermes_plugins.platforms__discord.runtime: '
                        f'Error handling message: not_found\n')
            run = self._run(root, log_text)
            self.assertEqual(run.stdout.strip(), '', 'a 2h-old failure is not a current one')

    def test_alerted_signature_re_arms_after_an_hour_of_silence(self):
        with tempfile.TemporaryDirectory(dir=SCRATCH_PARENT) as td:
            root = Path(td)
            now = int(datetime.datetime.now().timestamp())
            previous = {'sig': {'inbound_refused': {'last_seen': now - 7200, 'alerted': True}}}
            run = self._run(root, f'{_stamp(-7200)},317 ERROR hermes_plugins.platforms__discord.runtime: '
                                  f'Error handling message: not_found\n', previous=previous)
            self.assertIn('monitoring again', run.stdout)
            state = json.loads((root / 'previous.json').read_text())
            self.assertFalse(state['sig']['inbound_refused']['alerted'])

    def test_tail_bound_keeps_the_recent_end_and_drops_the_old_head(self):
        with tempfile.TemporaryDirectory(dir=SCRATCH_PARENT) as td:
            root = Path(td)
            filler = ''.join(f'{_stamp()},000 INFO gateway.run: filler {i:04d} ' + '-' * 400 + '\n'
                             for i in range(100))
            sig = (f'{_stamp()},317 ERROR hermes_plugins.platforms__discord.runtime: '
                   f'Error handling message: not_found\n')
            self.assertIn('inbound_refused', self._run(root, filler + sig, tail_bytes=8000).stdout)
            self.assertEqual(self._run(root, sig + filler, tail_bytes=8000).stdout.strip(), '',
                             'a signature before the tail bound was read as a current failure')


if __name__ == '__main__':
    unittest.main()
