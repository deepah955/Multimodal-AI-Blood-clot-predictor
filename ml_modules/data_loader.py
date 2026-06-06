import os
import torch
import pandas as pd
import numpy as np
from torch.utils.data import Dataset
import zipfile
import shutil

class ClinicalDataset(Dataset):
    """
    Standard Clinical Dataset for Multimodal Fusion.
    Expected Directory Structure:
    /dataset_root
        /metadata.csv (patient_id, risk_score, time_horizon, ...)
        /imaging_embeddings/ (patient_id.npy - 512d)
        /signal_sequences/ (patient_id.npy - sequence data)
        /cfd_features/ (patient_id.npy - flow data)
    """
    def __init__(self, root_dir, transform=None):
        self.root_dir = root_dir
        self.metadata = pd.read_csv(os.path.join(root_dir, 'metadata.csv'))
        self.transform = transform

    def __len__(self):
        return len(self.metadata)

    def __getitem__(self, idx):
        if torch.is_tensor(idx):
            idx = idx.tolist()

        patient_id = str(self.metadata.iloc[idx]['patient_id'])
        
        # 1. Load Imaging Embeddings (Pre-processed by MONAI)
        img_path = os.path.join(self.root_dir, 'imaging_embeddings', f'{patient_id}.npy')
        img_feat = np.load(img_path) if os.path.exists(img_path) else np.zeros(512)
        
        # 2. Load Signal Embeddings (Summary of LSTM or raw sequence)
        sig_path = os.path.join(self.root_dir, 'signal_sequences', f'{patient_id}.npy')
        sig_feat = np.load(sig_path) if os.path.exists(sig_path) else np.zeros(64)
        
        # 3. Load EHR Features (Directly from CSV)
        # Assuming columns 5 to 21 are EHR features
        ehr_feat = self.metadata.iloc[idx, 5:21].values.astype('float32')
        
        # 4. Load CFD Features
        cfd_path = os.path.join(self.root_dir, 'cfd_features', f'{patient_id}.npy')
        cfd_feat = np.load(cfd_path) if os.path.exists(cfd_path) else np.zeros(10)

        # Labels
        risk_label = np.array([self.metadata.iloc[idx]['risk_score']], dtype='float32')
        time_label = np.array([self.metadata.iloc[idx]['time_horizon']], dtype='float32')
        
        # Convert to torch
        sample = {
            'image': torch.from_numpy(img_feat).float(),
            'signal': torch.from_numpy(sig_feat).float(),
            'ehr': torch.from_numpy(ehr_feat).float(),
            'cfd': torch.from_numpy(cfd_feat).float(),
            'labels': {
                'risk': torch.from_numpy(risk_label).float(),
                'time': torch.from_numpy(time_label).float()
            }
        }

        return sample

def extract_and_validate_dataset(zip_path, extract_to):
    """
    Extracts a ZIP bundle and ensures clinical structure is present.
    """
    try:
        with zipfile.ZipFile(zip_path, 'r') as zip_ref:
            zip_ref.extractall(extract_to)
        
        # Check for metadata.csv
        if not os.path.exists(os.path.join(extract_to, 'metadata.csv')):
            return False, "Missing metadata.csv in bundle."
            
        return True, "Dataset structured correctly."
    except Exception as e:
        return False, str(e)
