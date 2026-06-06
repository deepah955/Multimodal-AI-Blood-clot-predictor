import torch
import torch.nn as nn
import numpy as np
import os

class PositionalEncoding(nn.Module):
    """Sinusoidal positional encoding for temporal sequences."""
    def __init__(self, d_model: int, max_len: int = 1000, dropout: float = 0.1):
        super().__init__()
        self.dropout = nn.Dropout(p=dropout)
        pe = torch.zeros(max_len, d_model)
        position = torch.arange(0, max_len, dtype=torch.float).unsqueeze(1)
        div_term = torch.exp(torch.arange(0, d_model, 2).float() * (-np.log(10000.0) / d_model))
        pe[:, 0::2] = torch.sin(position * div_term)
        pe[:, 1::2] = torch.cos(position * div_term)
        pe = pe.unsqueeze(0)  # (1, max_len, d_model)
        self.register_buffer('pe', pe)

    def forward(self, x):
        x = x + self.pe[:, :x.size(1), :]
        return self.dropout(x)


class WearableTransformer(nn.Module):
    """
    Temporal Transformer for physiological signal analysis.
    Replaces LSTM to capture long-range temporal dependencies and
    correlate wearable spikes with EHR historical context.

    Input: (batch, seq_len, input_features)
    Output: risk score scalar [0, 1]
    """
    def __init__(self, input_size: int = 7, d_model: int = 64,
                 nhead: int = 4, num_encoder_layers: int = 3,
                 dim_feedforward: int = 256, dropout: float = 0.1,
                 max_seq_len: int = 1000):
        super().__init__()
        self.input_proj = nn.Linear(input_size, d_model)
        self.pos_enc = PositionalEncoding(d_model, max_len=max_seq_len, dropout=dropout)

        encoder_layer = nn.TransformerEncoderLayer(
            d_model=d_model,
            nhead=nhead,
            dim_feedforward=dim_feedforward,
            dropout=dropout,
            batch_first=True,
            norm_first=True  # Pre-LN for more stable training
        )
        self.encoder = nn.TransformerEncoder(encoder_layer, num_layers=num_encoder_layers)

        # CLS token for classification pooling (BERT-style)
        self.cls_token = nn.Parameter(torch.randn(1, 1, d_model))

        self.head = nn.Sequential(
            nn.LayerNorm(d_model),
            nn.Linear(d_model, 32),
            nn.GELU(),
            nn.Dropout(dropout),
            nn.Linear(32, 1),
            nn.Sigmoid()
        )

    def forward(self, x, src_key_padding_mask=None):
        # x: (batch, seq_len, input_size)
        x = self.input_proj(x)  # (batch, seq_len, d_model)
        x = self.pos_enc(x)

        # Prepend CLS token
        batch_size = x.size(0)
        cls_tokens = self.cls_token.expand(batch_size, -1, -1)
        x = torch.cat([cls_tokens, x], dim=1)

        # Transformer encoding
        encoded = self.encoder(x, src_key_padding_mask=None)

        # Use CLS token output for risk classification
        cls_out = encoded[:, 0, :]
        return self.head(cls_out)

    def get_attention_weights(self, x):
        """Returns attention weights from the last layer for XAI visualization."""
        x = self.input_proj(x)
        x = self.pos_enc(x)
        batch_size = x.size(0)
        cls_tokens = self.cls_token.expand(batch_size, -1, -1)
        x = torch.cat([cls_tokens, x], dim=1)

        attn_weights_all = []
        for layer in self.encoder.layers:
            # Access multi-head attention weights
            _, attn_weights = layer.self_attn(x, x, x, need_weights=True, average_attn_weights=True)
            attn_weights_all.append(attn_weights.detach().cpu().numpy())
            x = layer(x)

        return attn_weights_all


class WearableRiskPredictor:
    """
    Upgraded predictor using Temporal Transformer instead of LSTM.
    Falls back to LSTM weights path if transformer weights not found.
    """
    def __init__(self, model_path: str = "ml_modules/wearable_signal/transformer_model.pth"):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.model = WearableTransformer().to(self.device)

        # Try loading transformer weights first, then LSTM path
        loaded = False
        for path in [model_path, "ml_modules/wearable_signal/signal_model.pth"]:
            if os.path.exists(path):
                try:
                    state = torch.load(path, map_location=self.device)
                    self.model.load_state_dict(state, strict=False)
                    print(f"WearableTransformer: Loaded weights from {path}")
                    loaded = True
                    break
                except Exception as e:
                    print(f"WearableTransformer: Could not load from {path}: {e}")

        if not loaded:
            print("WearableTransformer: No weights found. Using randomly initialized model.")

        self.model.eval()

    def preprocess(self, signal_data: np.ndarray) -> torch.Tensor:
        """
        Normalize and reshape input signal.
        Expected: (seq_len, features) → (1, seq_len, features)
        """
        if len(signal_data.shape) == 1:
            signal_data = signal_data.reshape(-1, 1)
        # Min-max normalize per feature
        min_vals = signal_data.min(axis=0, keepdims=True)
        max_vals = signal_data.max(axis=0, keepdims=True)
        denom = np.where(max_vals - min_vals == 0, 1, max_vals - min_vals)
        signal_data = (signal_data - min_vals) / denom
        return torch.from_numpy(signal_data).unsqueeze(0).float().to(self.device)

    def predict_risk(self, signal_data: np.ndarray) -> float:
        """
        Predict hemodynamic instability / clot risk from time-series wearable data.
        Returns a risk score between 0.0 and 1.0.
        """
        input_tensor = self.preprocess(signal_data)
        with torch.no_grad():
            risk_score = self.model(input_tensor)
        return float(risk_score.item())

    def get_temporal_attention(self, signal_data: np.ndarray) -> list:
        """
        Returns attention weights for XAI visualization — which time points
        the model focused on most for its risk prediction.
        """
        input_tensor = self.preprocess(signal_data)
        return self.model.get_attention_weights(input_tensor)


if __name__ == "__main__":
    predictor = WearableRiskPredictor()
    # Simulate 5 minutes of data at 1 Hz (7 channels: hr, spo2, resp, temp, ax, ay, az)
    mock_signal = np.random.rand(300, 7)
    risk = predictor.predict_risk(mock_signal)
    print(f"Predicted Temporal Risk Score: {risk:.4f}")
