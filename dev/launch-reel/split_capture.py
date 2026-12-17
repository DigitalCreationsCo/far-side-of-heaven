"""Split the native VP8 IVF capture at the capture rig's shot boundaries, without re-encoding."""
from pathlib import Path
import sys
import struct

path, dest = Path(sys.argv[1]), Path(sys.argv[2])
dest.mkdir(parents=True, exist_ok=True)
shots = [('01-freeblock-to-vespera',108),('02-jungle',108),('03-lanternfall-reveal',132),
         ('04-seijaku',108),('05-alpine-road',120)]
with path.open('rb') as f:
    header=f.read(32)
    assert header[:4] == b'DKIF' and header[8:12] == b'VP80'
    for name, count in shots:
        with (dest/(name+'.ivf')).open('wb') as out:
            out.write(header[:24] + struct.pack('<I',count) + header[28:])
            for i in range(count):
                frame_header=f.read(12)
                if len(frame_header)!=12:
                    raise ValueError('Capture ended before '+name)
                length,_=struct.unpack('<IQ',frame_header)
                data=f.read(length)
                if len(data)!=length:
                    raise ValueError('Truncated encoded frame')
                if i==0 and data[0]&1:
                    raise ValueError('Shot does not start with a keyframe')
                out.write(struct.pack('<IQ',length,i))
                out.write(data)
    if f.read(1):
        raise ValueError('Capture contains unexpected trailing frames')
