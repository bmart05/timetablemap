"""Read room shapes off a rendered floor-plan image, by colour.

Usage (Python 3 with numpy, opencv-python and Pillow; pdftotext from poppler):

    python3 scripts/tools/plan_regions.py PAGE.png PLAN.pdf PAGE_NUMBER \
        --box x1,y1,x2,y2 --dpi 144 [--ref 3A.082=nancy-rothwell-3A.082 ...] > shapes.json

Why: wayfinding plans like the Nancy Rothwell one are flat-coloured: every
room is a solid block of one colour (tan for offices, blue for workspace,
dark navy for stairs...). Reading corners by eye is slow and error-prone, so
this finds each block of colour (connected components), turns its edge into a
polygon, and names it from the PDF's own text (pdftotext -bbox gives every
label's position). Its output is the "shapes" list of a floor-plan spec
(scripts/lib/floorplanSpec.ts), in pixels of PAGE.png. Check the result in
the floor-plan viewer (npm run floorplans) with the source overlay on.

It only reads the image and the PDF; it writes nothing but stdout.
"""
import argparse
import html
import json
import re
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image

# Fill colours used by the plan (RGB), what each means, and the shape kind.
PALETTE = [
    ((190, 177, 153), 'room', None),  # tan: rooms named by their number
    ((0, 155, 222), 'room', 'Workspace'),
    ((43, 120, 166), 'room', 'Collaboration and study space'),
    ((7, 145, 160), 'room', 'Toilets'),
    ((163, 25, 92), 'room', 'Computer cluster'),
    (((211, 121, 21), (179, 104, 16)), 'room', None),  # orange + its darker shading: lecture theatres
    ((186, 178, 116), 'room', 'Core meeting point'),
    ((149, 193, 31), 'room', 'Informal study space'),
    ((207, 59, 28), 'room', 'Student support hub'),
    ((231, 220, 156), 'room', None),
    ((184, 133, 168), 'room', None),
    ((42, 63, 82), 'stairs', 'Stairs'),
    ((57, 52, 49), 'stairs', 'Lifts'),
    ((229, 229, 229), 'void', 'Void (open to the floor below)'),
]
CORRIDOR = (218, 202, 173)  # the floor itself
ANNOTATION_RED = (255, 38, 0)  # notes drawn on top of the plan, not part of it
ICON_AREA = 2500  # px at 144 dpi: smaller than the smallest real room we link
TOLERANCE = 8  # max difference per channel: enough for flat fills, but keeps the thin lines between rooms
MIN_AREA = 120  # px; smaller blobs are icons or slivers
ROOM_CODE = re.compile(r'^\d[A-Z]\.?\d+(\.\d+)?[A-Z]?$')


def words(pdf, page, scale):
    """Every word on the page with its centre in image pixels."""
    out = subprocess.run(
        ['pdftotext', '-bbox', '-f', str(page), '-l', str(page), pdf, '-'],
        check=True, capture_output=True, text=True,
    ).stdout
    found = []
    for m in re.finditer(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>', out):
        x1, y1, x2, y2 = (float(v) * scale for v in m.groups()[:4])
        found.append(((x1 + x2) / 2, (y1 + y2) / 2, html.unescape(m.group(5))))
    return found


def mask_for(rgb, colour, tolerance=TOLERANCE):
    """Pixels close to `colour` (or to any of several colours, given as a tuple of tuples)."""
    if isinstance(colour[0], tuple):
        result = np.zeros(rgb.shape[:2], np.uint8)
        for c in colour:
            result |= mask_for(rgb, c, tolerance)
        return result
    diff = np.abs(rgb.astype(np.int16) - np.array(colour, dtype=np.int16)).max(axis=2)
    return (diff <= tolerance).astype(np.uint8)


def polygon(contour, offset):
    """Simplify a contour to a few corners (plans are mostly rectangles)."""
    approx = cv2.approxPolyDP(contour, 2.5, True)
    return [[int(p[0][0]) + offset[0], int(p[0][1]) + offset[1]] for p in approx]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('image')
    parser.add_argument('pdf')
    parser.add_argument('page', type=int)
    parser.add_argument('--box', required=True, help='x1,y1,x2,y2: the building on the image')
    parser.add_argument('--dpi', type=float, default=144)
    parser.add_argument('--ref', action='append', default=[], help='LABEL=room-id, to link a room to rooms.ts')
    args = parser.parse_args()

    x1, y1, x2, y2 = (int(v) for v in args.box.split(','))
    rgb = np.ascontiguousarray(np.array(Image.open(args.image).convert('RGB'))[y1:y2, x1:x2])
    # Someone drew red notes on this plan ("Parallel sessions" with a red
    # ellipse). They are not part of the building, so paint them out with
    # the colours around them before reading the rooms.
    notes = cv2.dilate(mask_for(rgb, ANNOTATION_RED, 40), np.ones((3, 3), np.uint8))
    rgb = cv2.inpaint(rgb, notes, 5, cv2.INPAINT_TELEA)
    refs = dict(r.split('=', 1) for r in args.ref)
    labels = [(x - x1, y - y1, t) for x, y, t in words(args.pdf, args.page, args.dpi / 72) if x1 <= x < x2 and y1 <= y < y2]

    shapes = []
    # The floor outline: everything coloured inside the box (corridor or any
    # palette colour, except the light grey of voids, which is also the page
    # background). Voids inside the floor are then filled by taking only the
    # outer edge.
    floor = mask_for(rgb, CORRIDOR)
    for colour, kind, _ in PALETTE:
        if kind != 'void':
            floor |= mask_for(rgb, colour)
    floor = cv2.morphologyEx(floor, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    contours, _ = cv2.findContours(floor, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    biggest = max(contours, key=cv2.contourArea)
    shapes.append({'kind': 'floor', 'pixels': polygon(biggest, (x1, y1))})

    for colour, kind, default_name in PALETTE:
        mask = mask_for(rgb, colour)
        # Opening removes 1-2 px bridges where two rooms' fills touch through
        # an anti-aliased dividing line, so they are found as two rooms.
        # Closing then joins pieces that a room number split apart (text
        # strokes leave gaps of 1-2 px; the lines between rooms are 3 px).
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for contour in contours:
            if cv2.contourArea(contour) < MIN_AREA:
                continue
            if kind == 'void':
                # Grey is also the page background: keep only grey well inside the floor.
                x, y, w, h = cv2.boundingRect(contour)
                if any(cv2.pointPolygonTest(biggest, (float(px), float(py)), True) < 3
                       for px, py in [(x, y), (x + w - 1, y), (x, y + h - 1), (x + w - 1, y + h - 1)]):
                    continue
            x, y, w, h = cv2.boundingRect(contour)
            own = np.zeros_like(mask)
            cv2.drawContours(own, [contour], -1, 1, thickness=cv2.FILLED)
            pixels = int((own & mask).sum())
            # A thin frame of this colour (e.g. the margin inside the
            # building's outer wall) encloses a lot but is mostly empty: skip.
            if pixels < 0.3 * cv2.contourArea(contour) or w * h > 0.5 * rgb.shape[0] * rgb.shape[1]:
                continue
            # A piece of a line, such as the outer wall where a red note cut
            # it, has a big bounding box but almost nothing in it.
            if pixels < 0.15 * w * h:
                continue
            # Icons (toilets, wheelchair, study) use the room colours too.
            # They are small and round, so they fill little of their box.
            if w * h < ICON_AREA and pixels < 0.5 * w * h:
                continue
            # Almost every room is a rectangle. Text and icons that run over a
            # room's edge (and the red notes drawn on the plan) bite notches
            # out of its colour, so a shape that fills most of its bounding
            # box is taken to be that box. Real L-shapes fill much less.
            if pixels >= 0.8 * w * h:
                contour = np.array([[[x, y]], [[x + w - 1, y]], [[x + w - 1, y + h - 1]], [[x, y + h - 1]]], dtype=np.int32)
            inside = [t for x, y, t in labels if cv2.pointPolygonTest(contour, (x, y), False) >= 0]
            codes = [t for t in inside if ROOM_CODE.match(t)]
            name = ' / '.join(codes) if codes else default_name
            shape = {'kind': kind}
            ref = next((refs[c] for c in codes if c in refs), None)
            if ref:
                shape['ref'] = ref
            if name:
                shape['name'] = name
            shape['pixels'] = polygon(contour, (x1, y1))
            shapes.append(shape)

    # An icon drawn on a linked room (the toilet sign on a theatre's edge)
    # would cover part of it: drop unlinked shapes centred inside one.
    linked_boxes = [np.array(s['pixels']) for s in shapes if s.get('ref')]
    def inside_linked(shape):
        if shape.get('ref') or shape['kind'] == 'floor':
            return False
        cx, cy = np.array(shape['pixels']).mean(axis=0)
        return any(b[:, 0].min() < cx < b[:, 0].max() and b[:, 1].min() < cy < b[:, 1].max() for b in linked_boxes)
    shapes = [s for s in shapes if not inside_linked(s)]

    linked = {s.get('ref') for s in shapes} - {None}
    for label, ref in refs.items():
        if ref not in linked:
            print(f'warning: no shape found for {label}', file=sys.stderr)
    print(f'{len(shapes)} shapes', file=sys.stderr)
    json.dump(shapes, sys.stdout, indent=1)


if __name__ == '__main__':
    main()
