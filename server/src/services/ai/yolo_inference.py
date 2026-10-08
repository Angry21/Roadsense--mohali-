#!/usr/bin/env python3
"""
RoadSense Local YOLO Pothole Inference Engine.

Provides real, local vision inference using YOLOv8 finetuned on road potholes.
Supports JPEG, PNG, and WebP input.

Usage Modes:
1. One-shot CLI with file path:
   python yolo_inference.py --image <image_path>

2. One-shot CLI via stdin:
   python yolo_inference.py --stdin

3. Persistent HTTP microservice (fastest for live demonstrations):
   python yolo_inference.py --serve [--port 5005] [--weights path/to/model.pt]
"""

import sys
import os
import io
import time
import json
import argparse
from http.server import HTTPServer, BaseHTTPRequestHandler
from PIL import Image

try:
    from ultralytics import YOLO
except ImportError:
    print(json.dumps({
        "ok": False,
        "error": "ultralytics package is not installed. Run 'pip install ultralytics pillow torch'."
    }))
    sys.exit(1)

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))

def find_default_model_path():
    candidates = [
        os.path.abspath(os.path.join(SCRIPT_DIR, "..", "..", "..", "models", "pothole_yolov8.pt")),
        os.path.abspath(os.path.join(os.getcwd(), "server", "models", "pothole_yolov8.pt")),
        os.path.abspath(os.path.join(os.getcwd(), "models", "pothole_yolov8.pt")),
        os.path.abspath(os.path.join(SCRIPT_DIR, "..", "..", "..", "..", "server", "models", "pothole_yolov8.pt")),
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    return candidates[0]

DEFAULT_MODEL_PATH = find_default_model_path()


def get_model(weights_path: str = None) -> YOLO:
    path = weights_path or DEFAULT_MODEL_PATH
    if not os.path.exists(path):
        raise FileNotFoundError(f"Model weights not found at {path}")
    return YOLO(path)


def run_inference(model: YOLO, img_input, conf_threshold: float = 0.25) -> dict:
    t_start = time.time()
    
    # Load image via Pillow (handles JPEG, PNG, WEBP, etc.)
    if isinstance(img_input, (bytes, bytearray)):
        img = Image.open(io.BytesIO(img_input))
    elif isinstance(img_input, str):
        img = Image.open(img_input)
    elif isinstance(img_input, Image.Image):
        img = img_input
    else:
        raise ValueError(f"Unsupported image input type: {type(img_input)}")

    img_format = img.format or "UNKNOWN"
    width, height = img.size

    # Ultralytics predict
    results = model.predict(source=img, conf=conf_threshold, verbose=False)
    t_infer = time.time() - t_start

    res = results[0]
    boxes = []
    
    for box in res.boxes:
        xyxy = box.xyxy[0].tolist()
        confidence = float(box.conf[0])
        cls_id = int(box.cls[0])
        cls_name = model.names.get(cls_id, "pothole")
        
        boxes.append({
            "x1": round(xyxy[0], 2),
            "y1": round(xyxy[1], 2),
            "x2": round(xyxy[2], 2),
            "y2": round(xyxy[3], 2),
            "confidence": round(confidence, 4),
            "class": cls_name
        })

    # Sort boxes by confidence descending
    boxes.sort(key=lambda b: b["confidence"], reverse=True)

    return {
        "ok": True,
        "width": width,
        "height": height,
        "format": img_format,
        "detections_count": len(boxes),
        "boxes": boxes,
        "highest_confidence": boxes[0]["confidence"] if boxes else 0.0,
        "inference_time_ms": round(t_infer * 1000, 1),
        "model_name": "yolov8-pothole-finetuned",
        "classes": model.names
    }


class InferenceHTTPRequestHandler(BaseHTTPRequestHandler):
    model = None

    def log_message(self, format, *args):
        # Concise logging
        sys.stderr.write(f"[YOLO Engine] {self.address_string()} - {format % args}\n")

    def do_GET(self):
        if self.path in ("/health", "/api/health", "/"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            response = {
                "ok": True,
                "service": "roadsense-yolo-engine",
                "model": "yolov8-pothole-finetuned",
                "classes": self.model.names if self.model else {}
            }
            self.wfile.write(json.dumps(response).encode("utf-8"))
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        if self.path in ("/predict", "/api/predict"):
            content_length = int(self.headers.get("Content-Length", 0))
            if content_length <= 0:
                self.send_response(400)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"ok": False, "error": "Empty body"}).encode("utf-8"))
                return

            body_bytes = self.rfile.read(content_length)
            
            try:
                result = run_inference(self.model, body_bytes)
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(json.dumps(result).encode("utf-8"))
            except Exception as e:
                self.send_response(500)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"ok": False, "error": str(e)}).encode("utf-8"))
        else:
            self.send_response(404)
            self.end_headers()


def start_server(port: int = 5005, weights_path: str = None):
    print(f"[YOLO Engine] Loading model from {weights_path or DEFAULT_MODEL_PATH}...")
    model = get_model(weights_path)
    InferenceHTTPRequestHandler.model = model
    
    server_address = ("127.0.0.1", port)
    httpd = HTTPServer(server_address, InferenceHTTPRequestHandler)
    print(f"[YOLO Engine] Live inference server ready on http://127.0.0.1:{port}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n[YOLO Engine] Stopping server...")
        httpd.server_close()


def main():
    parser = argparse.ArgumentParser(description="RoadSense YOLO Pothole Inference Engine")
    parser.add_argument("--image", type=str, help="Path to input image file (JPEG, PNG, WEBP)")
    parser.add_argument("--stdin", action="store_true", help="Read raw image bytes from stdin")
    parser.add_argument("--serve", action="store_true", help="Run as persistent local HTTP microservice")
    parser.add_argument("--port", type=int, default=5005, help="Port for persistent HTTP microservice")
    parser.add_argument("--weights", type=str, default=None, help="Path to YOLO weights (.pt)")
    parser.add_argument("--conf", type=float, default=0.25, help="Confidence threshold")

    args = parser.parse_args()

    if args.serve:
        start_server(port=args.port, weights_path=args.weights)
        return

    weights_path = args.weights or DEFAULT_MODEL_PATH
    if not os.path.exists(weights_path):
        print(json.dumps({
            "ok": False,
            "error": f"Model weights not found at {weights_path}"
        }), file=sys.stderr)
        sys.exit(1)

    model = get_model(weights_path)

    if args.stdin:
        img_bytes = sys.stdin.buffer.read()
        if not img_bytes:
            print(json.dumps({"ok": False, "error": "No bytes received on stdin"}))
            sys.exit(1)
        result = run_inference(model, img_bytes, conf_threshold=args.conf)
        print(json.dumps(result))
    elif args.image:
        if not os.path.exists(args.image):
            print(json.dumps({"ok": False, "error": f"Image file not found: {args.image}"}))
            sys.exit(1)
        result = run_inference(model, args.image, conf_threshold=args.conf)
        print(json.dumps(result))
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
