"""Regenerate the offline ephemeris from NASA JSC's OEM. Python 3.10+."""
from pathlib import Path
from urllib.request import urlopen
import json, math, datetime as dt, xml.etree.ElementTree as ET
URL='https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.xml'
def epoch(value):
    for fmt in ('%Y-%j','%Y-%m-%d'):
        try:
            return round(dt.datetime.strptime(value,fmt+'T%H:%M:%S.%fZ').replace(tzinfo=dt.timezone.utc).timestamp()*1000)
        except ValueError:
            continue
    raise ValueError(value)
def parse(xml):
    root=ET.fromstring(xml)
    for element in root.iter():
        element.tag=element.tag.split('}')[-1]
    rows=[]
    for m in root.findall('.//metadata'):
        if any(m.findtext(k)!=v for k,v in dict(OBJECT_ID='1998-067-A',REF_FRAME='EME2000',TIME_SYSTEM='UTC',CENTER_NAME='EARTH').items()):
            raise ValueError('Unexpected spacecraft, time or frame')
    for node in root.iter('stateVector'):
        row=[epoch(node.findtext('EPOCH'))]
        for k in ['X','Y','Z','X_DOT','Y_DOT','Z_DOT']:
            e=node.find(k)
            if e.get('units')!=('km/s' if '_' in k else 'km'):
                raise ValueError('Unexpected units')
            row.append(round(float(e.text),9))
        if not (6600<math.hypot(*row[1:4])<7100 and 7<math.hypot(*row[4:])<8.5):
            raise ValueError('Invalid state vector')
        if rows and not 0<row[0]-rows[-1][0]<=300000:
            raise ValueError('Gap or unordered time')
        rows.append(row)
    if not root.findall('.//metadata') or rows[-1][0]-rows[0][0]<86400000:
        raise ValueError('Insufficient coverage')
    return dict(source=URL,issued=epoch(root.findtext('.//CREATION_DATE')),rows=rows)
def write(data):
    dest=Path(__file__).with_name('orbit.js')
    temp=dest.with_suffix('.tmp')
    temp.write_text('const OEM='+json.dumps(data,separators=(',',':'))+';\n')
    temp.replace(dest)
if __name__=='__main__':
    with urlopen(URL,timeout=30) as response:
        data=parse(response.read())
    write(data)
    print(len(data['rows']),'NASA states saved. Reload the atlas.')
