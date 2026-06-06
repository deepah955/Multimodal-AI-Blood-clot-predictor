import pydicom
import os
import numpy as np
import SimpleITK as sitk
from typing import List, Tuple

class DICOMParser:
    """
    Service for parsing DICOM series and converting them into 3D volumes
    for AI segmentation and CFD analysis.
    """
    
    @staticmethod
    def load_series(directory_path: str) -> Tuple[np.ndarray, dict]:
        """
        Loads a DICOM series from a directory and returns a 3D numpy array
        along with spatial metadata.
        """
        if not os.path.exists(directory_path):
            raise FileNotFoundError(f"Directory not found: {directory_path}")
            
        reader = sitk.ImageSeriesReader()
        dicom_names = reader.GetGDCMSeriesFileNames(directory_path)
        
        if not dicom_names:
            raise ValueError(f"No DICOM series found in {directory_path}")
            
        reader.SetFileNames(dicom_names)
        image = reader.Execute()
        
        volume = sitk.GetArrayFromImage(image) # Z, Y, X
        
        metadata = {
            "spacing": image.GetSpacing(),
            "origin": image.GetOrigin(),
            "direction": image.GetDirection(),
            "dimensions": image.GetSize(),
            "patient_name": DICOMParser._get_tag_vsafe(dicom_names[0], (0x0010, 0x0010)),
            "modality": DICOMParser._get_tag_vsafe(dicom_names[0], (0x0008, 0x0060))
        }
        
        return volume, metadata

    @staticmethod
    def _get_tag_vsafe(file_path: str, tag: Tuple[int, int]) -> str:
        try:
            ds = pydicom.dcmread(file_path)
            return str(ds.get(tag, "Unknown"))
        except:
            return "Unknown"

    @staticmethod
    def normalize_hu(volume: np.ndarray, level: int = 40, width: int = 400) -> np.ndarray:
        """
        Normalizes CT Hounsfield Units to [0, 1] range based on window level/width.
        """
        min_val = level - width / 2
        max_val = level + width / 2
        
        normalized = np.clip(volume, min_val, max_val)
        normalized = (normalized - min_val) / (max_val - min_val)
        
        return normalized.astype(np.float32)

if __name__ == "__main__":
    print("DICOM Parser initialized.")
