from app.adapters.base import JobPortalAdapter
from app.adapters.jobs.greenhouse import GreenhouseFeedAdapter
from app.adapters.jobs.manual_url import ManualUrlAdapter

_ADAPTERS: list[JobPortalAdapter] = [
    GreenhouseFeedAdapter(),
    ManualUrlAdapter(),
]


def get_adapters() -> list[JobPortalAdapter]:
    return list(_ADAPTERS)


def get_adapter_by_name(name: str) -> JobPortalAdapter | None:
    return next((a for a in _ADAPTERS if a.name == name), None)


def select_adapter_for_url(url: str) -> JobPortalAdapter:
    for adapter in _ADAPTERS:
        if adapter.can_handle(url):
            return adapter
    return ManualUrlAdapter()
