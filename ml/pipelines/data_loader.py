"""
data_loader.py
--------------
Load raw CSV or JSON token datasets from ml/datasets/ into a Pandas DataFrame.

Usage:
    from ml.pipelines.data_loader import load_dataset

    df = load_dataset("ml/datasets/sample_tokens.csv")
"""

import json
import pathlib

import pandas as pd


# Default location for raw dataset files
# __file__ is ml/pipelines/data_loader.py → parents[1] is ml/
DATASETS_DIR = pathlib.Path(__file__).resolve().parents[1] / "datasets"


def load_dataset(path: str | pathlib.Path | None = None) -> pd.DataFrame:
    """Load a CSV or JSON dataset and return a Pandas DataFrame.

    Parameters
    ----------
    path:
        Path to the dataset file.  If *None*, loads the bundled
        ``sample_tokens.csv`` file for quick end-to-end testing.

    Returns
    -------
    pd.DataFrame
        Raw token records with all columns preserved.

    Notes
    -----
    Supported formats: ``.csv`` and ``.json`` (records-oriented list).

    TODO: add support for pulling live on-chain snapshots via an RPC provider.
    """
    if path is None:
        path = DATASETS_DIR / "sample_tokens.csv"

    path = pathlib.Path(path)

    if not path.exists():
        raise FileNotFoundError(f"Dataset not found: {path}")

    suffix = path.suffix.lower()

    if suffix == ".csv":
        df = pd.read_csv(path)
    elif suffix == ".json":
        with path.open() as fh:
            records = json.load(fh)
        df = pd.DataFrame(records)
    else:
        raise ValueError(f"Unsupported file format '{suffix}'. Use .csv or .json.")

    print(f"[data_loader] Loaded {len(df)} rows from {path}")
    return df
