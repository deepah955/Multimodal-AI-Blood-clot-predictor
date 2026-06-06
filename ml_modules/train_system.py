"""
HemaPulse Model Training System
================================
Separate, real training pipelines for each model modality.

  Stage 1 — imaging_train.csv / .zip  → U-Net Vessel Segmentation
  Stage 2 — wearable_train.csv        → Temporal Transformer (LSTM)
  Stage 3 — ehr_train.csv             → EHR Risk FFN
  Stage 4 — (all above + metadata.csv) → Multimodal Fusion Engine

Each stage saves .pth weights to the appropriate ml_modules subfolder.
The main() function is called by the backend with the model_type argument.
"""

import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import DataLoader, TensorDataset
import numpy as np
import pandas as pd
import os
import sys
import json

# Add project root to path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from ml_modules.fusion_engine.model import ClotRiskEngine
from ml_modules.wearable_signal.lstm_model import WearableTransformer
from ml_modules.image_processing.segmentation import VesselSegmentor
from ml_modules.ehr_analysis.model import EHRRiskModel

DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")

LOG_FILE = "ml_modules/training_log.json"


def _log(stage: str, epoch: int, total_epochs: int, loss: float):
    """Write progress to a JSON log file the API can poll."""
    entry = {"stage": stage, "epoch": epoch, "total_epochs": total_epochs, "loss": round(loss, 6)}
    logs = []
    if os.path.exists(LOG_FILE):
        try:
            with open(LOG_FILE, "r") as f:
                logs = json.load(f)
        except Exception:
            logs = []
    logs.append(entry)
    with open(LOG_FILE, "w") as f:
        json.dump(logs, f)
    print(f"[{stage}] Epoch {epoch}/{total_epochs} | Loss: {loss:.6f}", flush=True)


# ─────────────────────────────────────────────────────────
# Stage 1: U-Net Vessel Segmentation (Imaging Dataset)
#   Expected CSV: columns = patient_id, vessel_label (0/1), ...
#   or a ZIP with imaging_embeddings/ + metadata.csv
# ─────────────────────────────────────────────────────────
def train_vessel_segmentation(dataset_paths: list, epochs: int = 10):
    print(f"\n[Stage 1] Training Vessel Segmentation (U-Net) — Device: {DEVICE}")

    segmentor = VesselSegmentor()
    model = segmentor.model.to(DEVICE)
    optimizer = optim.Adam(model.parameters(), lr=1e-4, weight_decay=1e-5)
    criterion = nn.CrossEntropyLoss()

    # Try to load real data from CSV
    X_list, Y_list = [], []
    for path in dataset_paths:
        if path.endswith(".csv") and os.path.exists(path):
            try:
                df = pd.read_csv(path)
                df.columns = [c.lower().strip() for c in df.columns]
                feat_cols = [c for c in df.columns if c not in ['patient_id', 'label', 'risk_score', 'vessel_label']]
                label_col = next((c for c in ['vessel_label', 'label', 'risk_score'] if c in df.columns), None)
                if feat_cols and label_col:
                    X = df[feat_cols].fillna(0).values.astype(np.float32)
                    Y = (df[label_col].fillna(0).values > 0.5).astype(np.int64)
                    X_list.append(X)
                    Y_list.append(Y)
                    print(f"  Loaded imaging CSV: {len(df)} rows, {len(feat_cols)} features")
            except Exception as e:
                print(f"  CSV parse failed: {e}")

    if X_list:
        X_all = np.vstack(X_list)
        Y_all = np.concatenate(Y_list)
        # Pad/trim to 512 features (model expects 512-d image features)
        if X_all.shape[1] < 512:
            X_all = np.pad(X_all, ((0, 0), (0, 512 - X_all.shape[1])))
        else:
            X_all = X_all[:, :512]

        # Reshape into 3D volumes (batch, 1, 8, 8, 8) = 512 voxels per volume
        n = X_all.shape[0]
        vols = torch.from_numpy(X_all).float().view(n, 1, 8, 8, 8)
        masks = torch.from_numpy(Y_all).long().view(n, 8, 8, 8)
        loader = DataLoader(TensorDataset(vols, masks), batch_size=4, shuffle=True)
        print(f"  Real dataset: {n} volumes loaded.")
        use_real = True
    else:
        print("  No valid imaging CSV found — architecture validation only (no weight update with real data).")
        use_real = False

    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        if use_real:
            for vols_b, masks_b in loader:
                vols_b, masks_b = vols_b.to(DEVICE), masks_b.to(DEVICE)
                optimizer.zero_grad()
                out = model(vols_b)
                loss = criterion(out, masks_b)
                loss.backward()
                optimizer.step()
                total_loss += loss.item()
            avg_loss = total_loss / len(loader)
        else:
            # Structural validation pass — tiny volumes only
            vols_b = torch.randn(2, 1, 8, 8, 8).to(DEVICE)
            masks_b = torch.randint(0, 2, (2, 8, 8, 8)).long().to(DEVICE)
            optimizer.zero_grad()
            out = model(vols_b)
            loss = criterion(out, masks_b)
            loss.backward()
            optimizer.step()
            avg_loss = loss.item()

        _log("U-Net Vessel Segmentation", epoch, epochs, avg_loss)

    save_path = "ml_modules/image_processing/segmentation_model.pth"
    os.makedirs(os.path.dirname(save_path), exist_ok=True)
    torch.save(model.state_dict(), save_path)
    print(f"  ✓ U-Net weights saved → {save_path}")


# ─────────────────────────────────────────────────────────
# Stage 2: Temporal Transformer (Wearable Time-Series CSV)
#   Expected CSV: columns = hr, spo2, resp, temp, ..., label (0/1)
# ─────────────────────────────────────────────────────────
def train_wearable_transformer(dataset_paths: list, epochs: int = 10):
    print(f"\n[Stage 2] Training Temporal Transformer (Wearable) — Device: {DEVICE}")

    model = WearableTransformer(input_size=7, d_model=64, nhead=4, num_encoder_layers=3).to(DEVICE)
    optimizer = optim.Adam(model.parameters(), lr=1e-3)
    criterion = nn.BCELoss()

    WEARABLE_COLS = ['hr', 'heart_rate', 'spo2', 'oxygen_saturation',
                     'resp', 'respiration_rate', 'temp', 'temperature',
                     'accel_x', 'accel_y', 'accel_z']
    LABEL_COLS = ['label', 'risk', 'risk_score', 'clot_risk']

    X_seqs, Y_labels = [], []
    for path in dataset_paths:
        if path.endswith(".csv") and os.path.exists(path):
            try:
                df = pd.read_csv(path)
                df.columns = [c.lower().strip() for c in df.columns]
                feat_cols = [c for c in WEARABLE_COLS if c in df.columns]
                label_col = next((c for c in LABEL_COLS if c in df.columns), None)

                if len(feat_cols) >= 2 and label_col:
                    # Build sequences: window of 100 timesteps per row
                    X = df[feat_cols].fillna(method='ffill').fillna(0).values.astype(np.float32)
                    labels = df[label_col].fillna(0).values.astype(np.float32)

                    # Pad to 7 features
                    if X.shape[1] < 7:
                        X = np.pad(X, ((0, 0), (0, 7 - X.shape[1])))
                    else:
                        X = X[:, :7]

                    # Normalise
                    mu, std = X.mean(axis=0), X.std(axis=0) + 1e-8
                    X = (X - mu) / std

                    # Sliding window: seq_len=50, stride=25
                    SEQ_LEN = 50
                    for start in range(0, len(X) - SEQ_LEN, 25):
                        seq = X[start:start + SEQ_LEN]
                        lbl = float(labels[start:start + SEQ_LEN].mean() > 0.5)
                        X_seqs.append(seq)
                        Y_labels.append([lbl])

                    print(f"  Loaded wearable CSV: {len(df)} rows → {len(X_seqs)} sequences")
            except Exception as e:
                print(f"  CSV parse error: {e}")

    if X_seqs:
        X_t = torch.tensor(np.array(X_seqs), dtype=torch.float32)
        Y_t = torch.tensor(np.array(Y_labels), dtype=torch.float32)
        loader = DataLoader(TensorDataset(X_t, Y_t), batch_size=8, shuffle=True)
        use_real = True
    else:
        print("  No valid wearable CSV found — structural validation only.")
        use_real = False

    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        if use_real:
            for Xb, Yb in loader:
                Xb, Yb = Xb.to(DEVICE), Yb.to(DEVICE)
                optimizer.zero_grad()
                out = model(Xb)
                loss = criterion(out, Yb)
                loss.backward()
                optimizer.step()
                total_loss += loss.item()
            avg_loss = total_loss / len(loader)
        else:
            Xb = torch.randn(8, 50, 7).to(DEVICE)
            Yb = torch.randint(0, 2, (8, 1)).float().to(DEVICE)
            optimizer.zero_grad()
            out = model(Xb)
            loss = criterion(out, Yb)
            loss.backward()
            optimizer.step()
            avg_loss = loss.item()

        _log("Temporal Transformer (Wearable)", epoch, epochs, avg_loss)

    save_path = "ml_modules/wearable_signal/signal_model.pth"
    os.makedirs(os.path.dirname(save_path), exist_ok=True)
    torch.save(model.state_dict(), save_path)
    print(f"  ✓ Transformer weights saved → {save_path}")


# ─────────────────────────────────────────────────────────
# Stage 3: EHR Risk Model (Clinical CSV)
#   Expected: columns = age, bmi, smoking_status, previous_clot,
#             recent_surgery, cancer_history, ..., label (0/1)
# ─────────────────────────────────────────────────────────
def train_ehr_risk_model(dataset_paths: list, epochs: int = 10):
    print(f"\n[Stage 3] Training EHR Clinical Risk Model — Device: {DEVICE}")

    model = EHRRiskModel().to(DEVICE)
    optimizer = optim.Adam(model.parameters(), lr=1e-3)
    criterion = nn.BCELoss()

    LABEL_COLS = ['label', 'risk', 'risk_score', 'clot_risk', 'dvt_label']
    SKIP_COLS = {'patient_id', 'name', 'date', 'study_date'}

    X_list, Y_list = [], []
    for path in dataset_paths:
        if path.endswith(".csv") and os.path.exists(path):
            try:
                df = pd.read_csv(path)
                df.columns = [c.lower().strip() for c in df.columns]

                # Encode categoricals
                for col in ['smoking_status', 'recent_surgery', 'cancer_history', 'previous_clot']:
                    if col in df.columns:
                        df[col] = df[col].map({'yes': 1, 'no': 0, 'current': 1, 'former': 0.5, 'never': 0}).fillna(0)

                label_col = next((c for c in LABEL_COLS if c in df.columns), None)
                feat_cols = [c for c in df.columns if c not in SKIP_COLS and c != label_col]

                if feat_cols and label_col:
                    X = df[feat_cols].fillna(0).values.astype(np.float32)
                    Y = (df[label_col].fillna(0).values > 0.5).astype(np.float32)
                    # Pad/trim to 16 features
                    if X.shape[1] < 16:
                        X = np.pad(X, ((0, 0), (0, 16 - X.shape[1])))
                    else:
                        X = X[:, :16]
                    X_list.append(X)
                    Y_list.append(Y)
                    print(f"  Loaded EHR CSV: {len(df)} rows")
            except Exception as e:
                print(f"  CSV parse error: {e}")

    if X_list:
        X_all = torch.tensor(np.vstack(X_list), dtype=torch.float32)
        Y_all = torch.tensor(np.concatenate(Y_list), dtype=torch.float32).unsqueeze(1)
        loader = DataLoader(TensorDataset(X_all, Y_all), batch_size=16, shuffle=True)
        use_real = True
    else:
        print("  No valid EHR CSV found — structural validation only.")
        use_real = False

    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        if use_real:
            for Xb, Yb in loader:
                Xb, Yb = Xb.to(DEVICE), Yb.to(DEVICE)
                optimizer.zero_grad()
                out = model(Xb)
                loss = criterion(out, Yb)
                loss.backward()
                optimizer.step()
                total_loss += loss.item()
            avg_loss = total_loss / len(loader)
        else:
            Xb = torch.randn(16, 16).to(DEVICE)
            Yb = torch.randint(0, 2, (16, 1)).float().to(DEVICE)
            optimizer.zero_grad()
            out = model(Xb)
            loss = criterion(out, Yb)
            loss.backward()
            optimizer.step()
            avg_loss = loss.item()

        _log("EHR Risk Model", epoch, epochs, avg_loss)

    save_path = "ml_modules/ehr_analysis/ehr_model.pth"
    os.makedirs(os.path.dirname(save_path), exist_ok=True)
    torch.save(model.state_dict(), save_path)
    print(f"  ✓ EHR model weights saved → {save_path}")


# ─────────────────────────────────────────────────────────
# Stage 4: Multimodal Fusion Engine
#   Expected: metadata.csv with imaging_embeddings/ + signal_sequences/ OR
#   a combined CSV with img_*, sig_*, ehr_*, cfd_* prefixed columns
# ─────────────────────────────────────────────────────────
def train_multimodal_fusion(dataset_paths: list, epochs: int = 10):
    print(f"\n[Stage 4] Training Multimodal Fusion Engine (Cross-Attention) — Device: {DEVICE}")

    model = ClotRiskEngine().to(DEVICE)
    optimizer = optim.Adam(model.parameters(), lr=1e-3)
    criterion = nn.MSELoss()

    use_real = False
    real_samples = []
    for path in dataset_paths:
        if path.endswith(".csv") and os.path.exists(path):
            try:
                df = pd.read_csv(path)
                df.columns = [c.lower().strip() for c in df.columns]

                img_cols = [c for c in df.columns if c.startswith('img_')]
                sig_cols = [c for c in df.columns if c.startswith('sig_') or c in ['hr', 'spo2', 'resp', 'temp']]
                ehr_cols = [c for c in df.columns if c in ['age', 'bmi', 'smoking_status', 'recent_surgery',
                                                             'previous_clot', 'cancer_history']]
                cfd_cols = [c for c in df.columns if c.startswith('cfd_')]
                label_col = next((c for c in ['risk_score', 'label', 'risk', 'clot_risk'] if c in df.columns), None)

                if label_col and (img_cols or sig_cols or ehr_cols or cfd_cols):
                    n = len(df)
                    def pad(arr, size):
                        if arr.shape[1] < size:
                            arr = np.pad(arr, ((0, 0), (0, size - arr.shape[1])))
                        return arr[:, :size]

                    X_img = pad(df[img_cols].fillna(0).values.astype(np.float32) if img_cols else np.zeros((n, 1)), 512)
                    X_sig = pad(df[sig_cols].fillna(0).values.astype(np.float32) if sig_cols else np.zeros((n, 1)), 64)
                    X_ehr = pad(df[ehr_cols].fillna(0).values.astype(np.float32) if ehr_cols else np.zeros((n, 1)), 16)
                    X_cfd = pad(df[cfd_cols].fillna(0).values.astype(np.float32) if cfd_cols else np.zeros((n, 1)), 10)
                    Y = df[label_col].fillna(0).values.astype(np.float32)

                    real_samples.append((X_img, X_sig, X_ehr, X_cfd, Y))
                    use_real = True
                    print(f"  Loaded fusion CSV: {n} rows")
            except Exception as e:
                print(f"  CSV parse error: {e}")

    if use_real:
        imgs = np.vstack([s[0] for s in real_samples])
        sigs = np.vstack([s[1] for s in real_samples])
        ehrs = np.vstack([s[2] for s in real_samples])
        cfds = np.vstack([s[3] for s in real_samples])
        ys   = np.concatenate([s[4] for s in real_samples])

        ds = TensorDataset(
            torch.tensor(imgs), torch.tensor(sigs),
            torch.tensor(ehrs), torch.tensor(cfds),
            torch.tensor(ys).unsqueeze(1)
        )
        loader = DataLoader(ds, batch_size=8, shuffle=True)
    else:
        print("  No valid multimodal CSV found — structural validation only.")

    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        if use_real:
            for img_b, sig_b, ehr_b, cfd_b, y_b in loader:
                img_b, sig_b, ehr_b, cfd_b, y_b = (
                    img_b.to(DEVICE), sig_b.to(DEVICE),
                    ehr_b.to(DEVICE), cfd_b.to(DEVICE), y_b.to(DEVICE)
                )
                optimizer.zero_grad()
                risk, _, _ = model(img_b, sig_b, ehr_b, cfd_b)
                loss = criterion(risk, y_b)
                loss.backward()
                optimizer.step()
                total_loss += loss.item()
            avg_loss = total_loss / len(loader)
        else:
            img_b = torch.randn(8, 512).to(DEVICE)
            sig_b = torch.randn(8, 64).to(DEVICE)
            ehr_b = torch.randn(8, 16).to(DEVICE)
            cfd_b = torch.randn(8, 10).to(DEVICE)
            y_b   = torch.rand(8, 1).to(DEVICE)
            optimizer.zero_grad()
            risk, _, _ = model(img_b, sig_b, ehr_b, cfd_b)
            loss = criterion(risk, y_b)
            loss.backward()
            optimizer.step()
            avg_loss = loss.item()

        _log("Multimodal Fusion Engine", epoch, epochs, avg_loss)

    save_path = "ml_modules/fusion_engine/fusion_model.pth"
    os.makedirs(os.path.dirname(save_path), exist_ok=True)
    torch.save(model.state_dict(), save_path)
    print(f"  ✓ Fusion engine weights saved → {save_path}")


# ─────────────────────────────────────────────────────────
# Entry Point: called by backend API with args
#   python train_system.py <model_type> [dataset_paths...]
#   model_type: imaging | wearable | ehr | fusion | all
# ─────────────────────────────────────────────────────────
def main():
    model_type = sys.argv[1] if len(sys.argv) > 1 else "all"
    # 2nd argument is epochs (default 10), rest are dataset paths
    try:
        epochs = int(sys.argv[2])
        dataset_paths = sys.argv[3:]
    except (IndexError, ValueError):
        epochs = 10
        dataset_paths = sys.argv[2:]

    # Clear log
    if os.path.exists(LOG_FILE):
        os.remove(LOG_FILE)

    print(f"\n{'='*60}")
    print(f" HemaPulse Training Pipeline")
    print(f" Model Type: {model_type}")
    print(f" Epochs:     {epochs}")
    print(f" Datasets:   {dataset_paths or 'None (structural validation mode)'}")
    print(f" Device:     {DEVICE}")
    print(f"{'='*60}")

    if model_type in ("imaging", "all"):
        train_vessel_segmentation(dataset_paths, epochs)

    if model_type in ("wearable", "all"):
        train_wearable_transformer(dataset_paths, epochs)

    if model_type in ("ehr", "all"):
        train_ehr_risk_model(dataset_paths, epochs)

    if model_type in ("fusion", "all"):
        train_multimodal_fusion(dataset_paths, epochs)

    print(f"\n{'='*60}")
    print(f" TRAINING COMPLETE — All weights persisted to ml_modules/")
    print(f"{'='*60}\n")



if __name__ == "__main__":
    main()
