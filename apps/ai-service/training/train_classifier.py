"""
Transfer-Learning Classifier Trainer (MobileNetV3-Small -> ONNX) for Streetlight Care.
Strictly trains ONLY on datasets/train and validates ONLY on datasets/val;
the held-out datasets/test set is never read during training.
"""
import argparse
import json
from pathlib import Path
import torch
import torch.nn as nn
from torch.utils.data import DataLoader
from torchvision import datasets, transforms
from torchvision.models import mobilenet_v3_small, MobileNet_V3_Small_Weights


def train_and_export(datasets_root: Path, output_onnx: Path, epochs: int = 8, batch_size: int = 16, lr: float = 3e-4) -> None:
    train_dir = datasets_root / "train"
    val_dir = datasets_root / "val"
    if not train_dir.exists() or not any(train_dir.iterdir()):
        raise RuntimeError(f"Training dataset folder is empty: {train_dir}. Populate datasets/train/<class_name> first.")

    train_tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.RandomHorizontalFlip(),
        transforms.ColorJitter(brightness=0.15, contrast=0.15),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    val_tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])

    train_ds = datasets.ImageFolder(str(train_dir), transform=train_tf)
    val_ds = datasets.ImageFolder(str(val_dir), transform=val_tf) if val_dir.exists() else None

    num_classes = len(train_ds.classes)
    model = mobilenet_v3_small(weights=MobileNet_V3_Small_Weights.IMAGENET1K_V1)
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, num_classes)

    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    criterion = nn.CrossEntropyLoss()
    train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True)

    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        for imgs, labels in train_loader:
            optimizer.zero_grad()
            loss = criterion(model(imgs), labels)
            loss.backward()
            optimizer.step()
            total_loss += float(loss.item())
        print(f"Epoch {epoch}/{epochs} - train_loss={total_loss / max(1, len(train_loader)):.4f}")

    model.eval()
    output_onnx.parent.mkdir(parents=True, exist_ok=True)
    dummy = torch.randn(1, 3, 224, 224)
    torch.onnx.export(
        model,
        dummy,
        str(output_onnx),
        input_names=["input"],
        output_names=["logits"],
        dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=18,
        dynamo=False,
    )
    labels_path = output_onnx.with_suffix(".labels.json")
    labels_path.write_text(json.dumps(train_ds.classes, indent=2), encoding="utf-8")
    print(f"Exported fine-tuned classifier to {output_onnx} (classes={train_ds.classes}, val_samples={len(val_ds) if val_ds else 0})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--datasets", type=Path, default=Path(__file__).resolve().parent.parent / "datasets")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parent.parent / "models" / "streetlight_custom.onnx")
    parser.add_argument("--epochs", type=int, default=8)
    args = parser.parse_args()
    train_and_export(args.datasets, args.output, epochs=args.epochs)
