"""Render the ten-second darkroom plate from the two photographic assets."""
from pathlib import Path
import subprocess

import cv2
import numpy as np


assets = Path(__file__).resolve().parents[1] / "public/assets/darkroom"
base = cv2.imread(str(assets / "worktop.webp"))
negative = cv2.imread(str(assets / "crossing.webp"), cv2.IMREAD_GRAYSCALE)
height, width = base.shape[:2]

# Corners are measured on an 840 x 560 reference of the physical sheet.
# The easel leaves a narrow, unexposed margin inside its four edges.
corners = np.float32([[271, 188], [690, 148], [718, 425], [296, 461]])
corners *= [width / 840, height / 560]
left, top, w, h = cv2.boundingRect(corners)
plate = base[top:top+h, left:left+w].astype(np.float32)
nh, nw = negative.shape
transform = cv2.getPerspectiveTransform(
    np.float32([[0, 0], [nw-1, 0], [nw-1, nh-1], [0, nh-1]]),
    corners - np.float32([left, top])
)
exposure = 1 - cv2.warpPerspective(negative, transform, (w, h), borderMode=cv2.BORDER_REPLICATE) / 255.
exposure = exposure.astype(np.float32)
mask = cv2.warpPerspective(np.ones_like(negative, dtype=np.float32), transform, (w, h))
mask = cv2.GaussianBlur(mask, (3, 3), .45)
y, x = np.mgrid[:h, :w].astype(np.float32)
u, v = x / w, y / h
# Low-frequency variations in developer flow break up the arrival of each tone.
flow = .24*np.sin(5*u + 3*v) + .17*np.sin(9*v - 2*u) + .08*np.cos(13*u + 8*v)
onset = .65 + 3.75 * (1 - exposure)**1.45 + flow
duration = 4.1 + 1.05*(1-exposure)
frames_per_second = 30
output = assets / "development.mp4"
command = ["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt",
           "bgr24", "-s", f"{width}x{height}", "-r", str(frames_per_second), "-i", "-",
           "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "19", "-pix_fmt", "yuv420p",
           "-movflags", "+faststart", "-g", "30", str(output)]
with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
    for frame in range(10 * frames_per_second):
        seconds = frame / frames_per_second
        growth = np.clip((seconds - onset) / duration, 0, 1)
        density = growth * growth * (3 - 2*growth) * exposure
        # Light crosses the silver layer twice and reflects off the paper base.
        reflection = (.045 + .955 * (1 - density)**1.36).astype(np.float32)
        swell = np.sin(12*v + 5*u - 2.5*seconds)
        wake = np.float32(.72 * np.exp(-.28*seconds))
        reflection = cv2.remap(reflection, x + wake*swell, y + .55*wake*swell,
                               cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        wet_print = plate * reflection[:, :, None]
        sheen = 1.7 * wake * (np.maximum(0, swell)**16) * growth
        wet_print += sheen[:, :, None]
        image = base.copy()
        image[top:top+h, left:left+w] = np.clip(
            plate + (wet_print - plate)*mask[:, :, None], 0, 255
        ).astype(np.uint8)
        encoder.stdin.write(image.tobytes())
    encoder.stdin.close()
    if encoder.wait():
        raise RuntimeError("Darkroom video encoding failed")
