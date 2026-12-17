"""Reassemble the archived originals into the chronological IVF source from the edit."""
import struct
import sys
from pathlib import Path

source, output = Path(sys.argv[1]), Path(sys.argv[2])
clips = sorted(source.glob('*.ivf'))
if len(clips) != 5:
    raise ValueError('Expected five ordered selected shots')
expected = [108,108,132,108,120]
reference = clips[0].read_bytes()[:32]
timestamp = 0
with output.open('wb') as target:
    target.write(reference[:24] + struct.pack('<I',sum(expected)) + reference[28:])
    for clip, count in zip(clips,expected):
        with clip.open('rb') as f:
            h=f.read(32)
            if h[:24] != reference[:24] or struct.unpack('<I',h[24:28])[0] != count:
                raise ValueError('Incompatible clip '+str(clip))
            for _ in range(count):
                size, _local_timestamp = struct.unpack('<IQ',f.read(12))
                data=f.read(size)
                if len(data) != size: raise ValueError('Truncated frame')
                target.write(struct.pack('<IQ',size,timestamp))
                target.write(data)
                timestamp += 1
            if f.read(1): raise ValueError('Unexpected trailing frames')
