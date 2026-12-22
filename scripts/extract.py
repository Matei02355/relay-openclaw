"""Rebuild the ODbL Portland road extract. Usage: uv run scripts/extract.py Portland.osm.pbf"""
# /// script
# requires-python = ">=3.11"
# dependencies = ["osmium==4.4.0", "shapely==2.2.0"]
# ///
import gzip, json, osmium as osm, shapely, sys
from shapely.geometry import box
from shapely.affinity import affine_transform
from collections import defaultdict

# Coordinates are metres on a local equirectangular plane, y increasing south.
origin = (-122.662,45.524)
scale = (78100,-111132)
radius = 10800
clip = box(-radius,-radius,radius,radius)
def pos(p):
    return [round((p.lon-origin[0])*scale[0]),round((p.lat-origin[1])*scale[1])]
def inside(p):
    return abs(p[0])<radius and abs(p[1])<radius

factory = osm.geom.WKBFactory()
paths = defaultdict(list)
roadnames = {}
vertices = {}
points = []
edges = []
def add(n):
    if n.ref not in vertices:
        vertices[n.ref]=len(points)
        points.append(pos(n))
    return vertices[n.ref]

# The parent river crosses the edge of the city extract. Close both banks
# against our clip rectangle and keep faces crossed by the main channel.
banks=set()
shore=[]
channels=[]
for rel in osm.FileProcessor(sys.argv[1],osm.osm.RELATION):
    if rel.id==215160:
        banks.update(m.ref for m in rel.members)
speeds={'motorway':68,'trunk':54,'primary':35,'secondary':30,'tertiary':26,
        'unclassified':21,'residential':20,'living_street':12,'service':13}
for obj in osm.FileProcessor(sys.argv[1]).with_locations().with_areas().with_filter(osm.filter.EntityFilter(osm.osm.WAY | osm.osm.AREA)):
    tag=obj.tags.get
    if obj.is_way():
        if obj.id in banks or (tag('name')=='Willamette River' and tag('waterway')=='river'):
            line=shapely.LineString([pos(n) for n in obj.nodes if n.location.valid()])
            (shore if obj.id in banks else channels).append(line)
        kind=tag('highway','').replace('_link','')
        if kind not in speeds or tag('area')=='yes' or len(obj.nodes)<2:continue
        if not obj.nodes[0].location.valid() or not inside(pos(obj.nodes[0])):continue
        if kind=='service' and (tag('service')!='alley' or tag('access')=='private'):continue
        nodes=[n for n in obj.nodes if n.location.valid()]
        if len(nodes)<2:continue
        layer=('freeway' if kind in ['motorway','trunk'] else 'main' if kind in ['primary','secondary','tertiary'] else 'street')
        if tag('bridge')=='yes':layer='bridge'
        coords=[pos(n) for n in nodes]
        if kind!='service':
            shape=shapely.LineString(coords).simplify(3)
            paths[layer].append([int(k) for p in shape.coords for k in p])
        if tag('access') in ['no','private','customers'] or tag('motor_vehicle') in ['no','private'] or tag('motorcar') in ['no','private']:continue
        way=[add(n) for n in nodes]
        if tag('oneway')=='-1':way.reverse()
        forward=tag('oneway') in ('yes','1','-1') or (tag('oneway')!='no' and (tag('junction')=='roundabout' or tag('highway')=='motorway'))
        speed=min(speeds[kind],29) if tag('highway').endswith('_link') else speeds[kind]
        name=tag('name','')
        edges.append([speed,int(forward),roadnames.setdefault(name,len(roadnames)),*way])
    elif obj.is_area():
        layer=None
        if tag('natural') in ('water','bay') or tag('waterway')=='riverbank':layer='water'
        elif tag('leisure') in ('park','garden','nature_reserve','golf_course','recreation_ground') or tag('landuse') in ('forest','cemetery','recreation_ground','meadow') or tag('natural') in ('wood','scrub'):layer='park'
        elif tag('landuse') in ('industrial','railway'):layer='industrial'
        elif tag('amenity') in ('university','college','school','hospital'):layer='campus'
        if not layer:continue
        try:
            geo=shapely.from_wkb(factory.create_multipolygon(obj))
            geom=affine_transform(geo,[scale[0],0,0,scale[1],-origin[0]*scale[0],-origin[1]*scale[1]])
            if not clip.intersects(geom):continue
            shape=geom.intersection(clip).simplify(6)
            for poly in shapely.get_parts(shape):
                if poly.geom_type=='Polygon' and poly.area>3000:
                    paths[layer].append([[round(k) for p in ring.coords for k in p] for ring in [poly.exterior,*poly.interiors]])
        except (RuntimeError,shapely.errors.GEOSException): continue

source='© OpenStreetMap contributors, ODbL 1.0, via BBBike Portland'
coast=shapely.union_all([clip.boundary,*shore])
river=shapely.union_all(channels)
for poly in shapely.get_parts(shapely.polygonize([coast])):
    if poly.intersects(river) and clip.covers(poly.representative_point()) and poly.area<clip.area/5:
        print('River',poly.area,poly.bounds)
        poly=poly.simplify(5)
        paths['water'].append([[round(k) for p in ring.coords for k in p] for ring in [poly.exterior,*poly.interiors]])
for file,data in [('plugin/data/network.json.gz',dict(vertices=points,edges=edges,names=list(roadnames))),('public/portland.json.gz',paths)]:
    data['source']=source
    with gzip.open(file,'wt',compresslevel=9) as f:json.dump(data,f,separators=(',',':'),ensure_ascii=False)
print(len(vertices),len(edges),[(k,len(v)) for k,v in paths.items()])
