import os
import pathlib
import subprocess
import tempfile
import unittest

SCRIPT = pathlib.Path(__file__).with_name('load-sanity-watchdog.sh')
SCRATCH = '/opt/data/cache/scratch'

class LoadSanityTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(dir=SCRATCH)
        self.root = pathlib.Path(self.tmp.name)
        fake = self.root / 'python3'
        fake.write_text('#!/bin/sh\ncase "$(cat)" in *loadavg*) printf "%s 1.0\\n" "$FAKE_STEAL";; *) printf "%s 0\\n" "$FAKE_CHROME";; esac\n')
        fake.chmod(0o755)

    def tearDown(self):
        self.tmp.cleanup()

    def run_watchdog(self, steal, chrome):
        env = dict(os.environ, PATH=f'{self.root}:' + os.environ['PATH'], LOAD_SANITY_STATE=str(self.root / 'state'), FAKE_STEAL=str(steal), FAKE_CHROME=str(chrome))
        return subprocess.run(['bash', str(SCRIPT)], env=env, text=True, capture_output=True, check=True).stdout

    def test_new_steal_alert_is_not_hidden_by_existing_chrome_breach(self):
        self.assertIn('chrome', self.run_watchdog(0, 1500))
        output = self.run_watchdog(80, 1500)
        self.assertIn('steal', output, output)
        self.assertEqual('', self.run_watchdog(80, 1500))

    def test_recurring_steal_realerts_while_chrome_stays_high(self):
        self.run_watchdog(80, 1500)
        self.assertEqual('', self.run_watchdog(0, 1500))
        self.assertIn('steal', self.run_watchdog(80, 1500))

    def test_full_recovery_announces_once(self):
        self.run_watchdog(80, 0)
        self.assertIn('recovered', self.run_watchdog(0, 0))
        self.assertEqual('', self.run_watchdog(0, 0))

    def test_migrates_legacy_bad_state(self):
        (self.root / 'state').write_text('bad\n')
        self.assertIn('steal', self.run_watchdog(80, 0))
        self.assertEqual('', self.run_watchdog(80, 0))

if __name__ == '__main__':
    unittest.main()
