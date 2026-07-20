"""Sibyl-compatible memory provider scaffold for Hermes (INERT TEMPLATE).

This plugin is a *structural placeholder*. It implements the real
``agent.memory_provider.MemoryProvider`` ABC exactly as the bundled memory
plugins (hindsight, byterover, holographic, ...) do, so it is discoverable and
loadable by Hermes' memory-plugin loader. However it is intentionally inert:

  * It performs NO network calls, NO disk writes, and registers NO tools.
  * ``is_available()`` returns ``False`` unless ``D0XEDDEV_SIBYL_ENABLE=1`` is
    set, so even if ``memory.provider: sibyl`` were configured it would refuse
    to activate.
  * The active memory provider is still selected via ``memory.provider`` in
    config.yaml — and this scaffold is NOT referenced there. Two independent
    guards keep it dormant.

Activation (Phase 2/3, human-approved only) means: wiring a real Sibyl backend,
setting credentials via ``hermes memory setup``, and setting
``memory.provider: sibyl`` in config.yaml. None of that happens here.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from agent.memory_provider import MemoryProvider

# Activation gate. The scaffold stays dormant unless an operator explicitly sets
# this env var during a controlled, reviewed activation test.
_ENABLE_ENV = "D0XEDDEV_SIBYL_ENABLE"


class SibylMemoryProvider(MemoryProvider):
    """Inert Sibyl-compatible memory provider.

    Mirrors the public ``MemoryProvider`` surface so Hermes can load it without
    error. Every mutating/network path is a no-op until a real backend is
    wired in during a later, reviewed activation phase.
    """

    def __init__(self) -> None:
        self._session_id: Optional[str] = None

    # -- Required (abstract) interface -------------------------------------

    @property
    def name(self) -> str:
        return "sibyl"

    def is_available(self) -> bool:
        """Dormant by default. Only reports ready when explicitly enabled."""
        import os

        return os.environ.get(_ENABLE_ENV, "") == "1"

    def initialize(self, session_id: str, **kwargs) -> None:
        # No backend, no store, no connection. Record the session id only so a
        # future activation can scope writes correctly.
        self._session_id = session_id

    def get_tool_schemas(self) -> List[Dict[str, Any]]:
        # Context-only placeholder: exposes no tools until a backend exists.
        return []

    # -- Optional hooks (all inert) ----------------------------------------

    def system_prompt_block(self) -> str:
        if self.is_available():
            return (
                "# Sibyl Memory\n"
                "Active (test activation). No backend configured — writes are "
                "no-ops. Replace this scaffold with a real Sibyl provider before "
                "relying on it."
            )
        return (
            "# Sibyl Memory\n"
            "Installed but INACTIVE. Not selected as the memory provider; no "
            "state is read or written. This is a structural placeholder."
        )

    def prefetch(self, query: str, *, session_id: str = "") -> str:
        return ""

    def sync_turn(
        self,
        user_content: str,
        assistant_content: str,
        *,
        session_id: str = "",
        messages: Optional[List[Dict[str, Any]]] = None,
    ) -> None:
        return None  # no-op

    def on_session_end(self, messages: List[Dict[str, Any]]) -> None:
        return None  # no-op

    def on_session_switch(
        self,
        new_session_id: str,
        *,
        parent_session_id: str = "",
        reset: bool = False,
        rewound: bool = False,
        **kwargs,
    ) -> None:
        self._session_id = new_session_id

    def shutdown(self) -> None:
        return None  # no-op


def register(ctx) -> None:
    """Plugin entry point. Registers the inert provider with Hermes.

    The real ``PluginContext.register_memory_provider`` and the loader's fake
    ``_ProviderCollector`` both accept this call, so the scaffold is loadable in
    both the full agent and the isolated verification harness.
    """
    ctx.register_memory_provider(SibylMemoryProvider())
