"""Application configuration. The active API is visual-only."""

import os
from pathlib import Path
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / ".env")
MODEL_DIRECTORY = Path(os.getenv("MODEL_DIRECTORY", str(PROJECT_ROOT / "models")))
if not MODEL_DIRECTORY.is_absolute():
    MODEL_DIRECTORY = PROJECT_ROOT / MODEL_DIRECTORY
YOLO_MODEL_NAME = "quill_detector_v5.pt"
RF_MODEL_NAME = "rf_vision_8_class.pkl"
SEGMENTATION_MODEL_NAME = "coin_quill_segmentation.pt"
SUPPORTED_GRADES = ("Alba", "C4", "C5", "C5 Special", "H1", "H2", "M4", "M5")
# Reference coin physical diameter: 26.4 millimetres; never centimetres.
REFERENCE_COIN_DIAMETER_MM = 26.4
# Nominal moisture reference: 14.0%; this constant is not an ADC-to-percentage calibration.
MOISTURE_LIMIT_PERCENT = 14.0
# Default encoded upload limit: 10 MiB; MAX_IMAGE_BYTES can override this at runtime.
MAX_IMAGE_BYTES = int(os.getenv("MAX_IMAGE_BYTES", str(10 * 1024 * 1024)))
# Reject decoded images larger than 24 million pixels to bound memory use.
MAX_IMAGE_PIXELS = 24_000_000
TEMP_VISUAL_UPLOAD_DIRECTORY = Path(
    os.getenv(
        "TEMP_VISUAL_UPLOAD_DIRECTORY",
        str(PROJECT_ROOT / "data" / "temporary-visual-uploads"),
    )
)
if not TEMP_VISUAL_UPLOAD_DIRECTORY.is_absolute():
    TEMP_VISUAL_UPLOAD_DIRECTORY = PROJECT_ROOT / TEMP_VISUAL_UPLOAD_DIRECTORY
DATABASE_URL = os.getenv("DATABASE_URL", "")
UPLOAD_DIRECTORY = Path(
    os.getenv("UPLOAD_DIRECTORY", str(PROJECT_ROOT / "data" / "grading-images"))
)
ALLOWED_ORIGINS = tuple(
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
)
# Legacy reference table, not the active diameter_grade() boundaries in ml/measurement/config.py.
# Configuration for future integration only; not executed by the mock service.
DIAMETER_RULES = {
    "Alba": {"min": 0, "max": 7, "max_inclusive": False},
    "C5 Special": {"min": 8, "max": 10, "max_inclusive": True},
    "C5": {"min": 10, "max": 12, "max_inclusive": True},
    "C4": {"min": 12, "max": 16, "max_inclusive": True},
    "M5": {"min": 18, "max": 23, "max_inclusive": True},
    "M4": {"min": 21, "max": 23, "max_inclusive": True},
    "H1": {"min": 23, "max": 32, "max_inclusive": True},
    "H2": {"min": 32, "max": 38, "max_inclusive": True},
}
# Candidate policy constants: minimum absolute probability 0.10 and normalized confidence 0.50.
MIN_ABSOLUTE_CANDIDATE_PROBABILITY = 0.10
MIN_NORMALIZED_CANDIDATE_CONFIDENCE = 0.50


# Container storage overrides; local development defaults are unchanged.
ASSISTANT_ENCODER_PATH = os.getenv(
    "ASSISTANT_ENCODER_PATH", "sentence-transformers/all-MiniLM-L6-v2"
)
ASSISTANT_ENCODER_CACHE = Path(
    os.getenv(
        "ASSISTANT_ENCODER_CACHE", str(PROJECT_ROOT / "data" / "assistant-encoder")
    )
)
V5_COLLECTION_DIRECTORY = Path(
    os.getenv(
        "V5_COLLECTION_DIRECTORY",
        str(PROJECT_ROOT / "backend_handoff" / "realworld_v5_collection"),
    )
)
if not ASSISTANT_ENCODER_CACHE.is_absolute():
    ASSISTANT_ENCODER_CACHE = PROJECT_ROOT / ASSISTANT_ENCODER_CACHE
if not V5_COLLECTION_DIRECTORY.is_absolute():
    V5_COLLECTION_DIRECTORY = PROJECT_ROOT / V5_COLLECTION_DIRECTORY
