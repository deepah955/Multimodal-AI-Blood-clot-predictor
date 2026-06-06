import torch
import torch.nn as nn
import torch.nn.functional as F

class CrossAttentionFusion(nn.Module):
    def __init__(self, embed_dim=128, num_heads=4):
        super(CrossAttentionFusion, self).__init__()
        self.attn = nn.MultiheadAttention(embed_dim, num_heads, batch_first=True)
        self.norm = nn.LayerNorm(embed_dim)

    def forward(self, query, key, value):
        # query, key, value shape: (batch, seq_len, embed_dim)
        attn_output, _ = self.attn(query, key, value)
        return self.norm(query + attn_output)

class ClotRiskEngine(nn.Module):
    def __init__(self, img_dim=512, sig_dim=64, ehr_dim=16, cfd_dim=10, embed_dim=128):
        super(ClotRiskEngine, self).__init__()
        
        # Modality encoders
        self.img_enc = nn.Linear(img_dim, embed_dim)
        self.sig_enc = nn.Linear(sig_dim, embed_dim)
        self.ehr_enc = nn.Linear(ehr_dim, embed_dim)
        self.cfd_enc = nn.Linear(cfd_dim, embed_dim)
        
        # Attention Layers
        self.fusion_layer = CrossAttentionFusion(embed_dim)
        
        # Final prediction heads
        self.risk_head = nn.Linear(embed_dim * 4, 1)
        self.time_head = nn.Linear(embed_dim * 4, 1)
        self.loc_head = nn.Linear(embed_dim * 4, 3) # (x, y, z) coordinate or probability across zones

    def forward(self, img_feat, sig_feat, ehr_feat, cfd_feat):
        # Project all modalities to same embedding space
        e_img = F.relu(self.img_enc(img_feat)).unsqueeze(1)
        e_sig = F.relu(self.sig_enc(sig_feat)).unsqueeze(1)
        e_ehr = F.relu(self.ehr_enc(ehr_feat)).unsqueeze(1)
        e_cfd = F.relu(self.cfd_enc(cfd_feat)).unsqueeze(1)
        
        # Concatenate for global context
        combined = torch.cat([e_img, e_sig, e_ehr, e_cfd], dim=1)
        
        # Self-attention for feature correlation
        # Querying image features against all others
        fused = self.fusion_layer(combined, combined, combined)
        
        # Flatten and predict
        flat = fused.view(fused.size(0), -1)
        
        risk = torch.sigmoid(self.risk_head(flat))
        time = F.softplus(self.time_head(flat)) # Ensure positive days
        loc = torch.softmax(self.loc_head(flat), dim=1)
        
        return risk, time, loc

    def estimate_clot_risk(self, img_feat, sig_feat, ehr_feat, cfd_feat):
        self.eval()
        with torch.no_grad():
            risk, time, loc = self.forward(img_feat, sig_feat, ehr_feat, cfd_feat)
            
        return {
            "risk_probability": risk.item(),
            "time_to_risk": float(time.item()),
            "location_coords": loc.cpu().numpy().tolist()[0]
        }

if __name__ == "__main__":
    engine = ClotRiskEngine()
    # Mock latent features
    img = torch.randn(1, 512)
    sig = torch.randn(1, 64)
    ehr = torch.randn(1, 16)
    cfd = torch.randn(1, 10)
    
    results = engine.estimate_clot_risk(img, sig, ehr, cfd)
    print("AI Multimodal Fusion Result:", results)
