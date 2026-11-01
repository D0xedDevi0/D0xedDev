"""Missing market data must not crash the watchlist collector."""
import unittest
from unittest.mock import patch

from mesh_terminal.adapters.dexscreener import DexScreenerAdapter
from mesh_terminal.schema import TokenSignal


class Bus:
    def __init__(self):
        self.events = []

    def publish(self, event):
        self.events.append(event)


class MissingMarketDataTest(unittest.TestCase):
    def test_poll_preserves_and_reports_missing_values(self):
        signal = TokenSignal(token="UNKNOWN", address="0x1", price_usd=None,
                             liquidity_usd=None, vol24h=None)
        bus = Bus()
        with patch("mesh_terminal.adapters.dexscreener.fetch_token", return_value=signal):
            result = DexScreenerAdapter(bus, {"0x1": "UNKNOWN"}).poll()
        self.assertEqual(result, [signal])
        self.assertIsNone(result[0].price_usd)
        self.assertIsNone(result[0].liquidity_usd)
        self.assertIn("px N/A", bus.events[0].text)
        self.assertIn("liq N/A", bus.events[0].text)
        self.assertIn("vol24h N/A", bus.events[0].text)


if __name__ == "__main__":
    unittest.main()
