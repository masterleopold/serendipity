"""Check which storage FileField selects without opening files or a database."""

import logging
import sys

import django
from django.conf import settings
from django.core.files.storage import FileSystemStorage, InMemoryStorage
from django.db.models import FileField

logging.basicConfig(level=logging.INFO)
backend = "django.core.files.storage.InMemoryStorage"
legacy = sys.argv[1] == "legacy"
if legacy:
    settings.configure(
        DEFAULT_FILE_STORAGE=backend,
        STATICFILES_STORAGE="django.contrib.staticfiles.storage.StaticFilesStorage",
    )
else:
    settings.configure(STORAGES={"default": {"BACKEND": backend}})
django.setup()
storage = FileField().storage
logging.getLogger(__name__).info(
    "%s %s %s", django.get_version(), sys.argv[1], storage.__class__.__name__
)
expected = (
    FileSystemStorage if legacy and django.VERSION[:2] >= (5, 1) else InMemoryStorage
)
assert isinstance(storage, expected)
