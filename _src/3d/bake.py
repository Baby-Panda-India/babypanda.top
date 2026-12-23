import bpy,sys,json,math,numpy as np
a=sys.argv[sys.argv.index('--')+1:]
res=int(a[0]);jobs=a[1:]   # site:light
L={'gold':(292,26,3.6,(1,.80,.58),.55),'dawn':(84,11,3.4,(1,.60,.36),.42),'day':(128,46,3.4,(1,.95,.87),.8),'dusk':(281,10,3.8,(1,.52,.28),.42)}
sc=bpy.context.scene
for o in list(bpy.data.objects):bpy.data.objects.remove(o)
sc.render.engine='CYCLES';p=bpy.context.preferences.addons['cycles'].preferences
for t in('OPTIX','CUDA'):
    try:
        p.compute_device_type=t;p.get_devices()
        for d in p.devices:d.use=d.type==t
        sc.cycles.device='GPU';break
    except Exception as e:print(e)
sc.cycles.samples=72;sc.cycles.use_denoising=True;sc.cycles.max_bounces=4
sc.render.resolution_x=sc.render.resolution_y=res;sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=.35
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(.42,.60,1,1)
cam=bpy.data.cameras.new('c');cam.type='ORTHO';cam.ortho_scale=1;co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);co.location=(0,0,3);sc.camera=co
sun=bpy.data.lights.new('s','SUN');sun.angle=math.radians(1.1);so=bpy.data.objects.new('s',sun);sc.collection.objects.link(so)
cur=None;ob=None
for j in jobs:
    s,l=j.split(':');az,el,pw,col,sky=L[l]
    if s!=cur:
        if ob:me=ob.data;bpy.data.objects.remove(ob);bpy.data.meshes.remove(me)
        m=json.load(open(f'data/{s}.json'));H=np.load(f'data/{s}-H.npy');n=H.shape[0]
        ex=json.load(open('exag.json'))[s];z=(H-m['min'])/(m['side']*1000)*ex
        g=np.linspace(-.5,.5,n,dtype=np.float32);X,Y=np.meshgrid(g,-g);v=np.stack([X,Y,z.astype(np.float32)],-1).reshape(-1,3)
        i=np.arange(n*n).reshape(n,n);q=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,4)
        me=bpy.data.meshes.new(s);me.vertices.add(len(v));me.vertices.foreach_set('co',v.ravel());me.loops.add(q.size);me.loops.foreach_set('vertex_index',q.ravel().astype(np.int32))
        me.polygons.add(len(q));me.polygons.foreach_set('loop_start',np.arange(0,q.size,4,dtype=np.int32));me.update(calc_edges=True)
        me.polygons.foreach_set('use_smooth',np.ones(len(q),bool))
        mt=bpy.data.materials.new(s);mt.use_nodes=True;nt=mt.node_tree;b=nt.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=.95;b.inputs['Specular IOR Level'].default_value=.15
        tx=nt.nodes.new('ShaderNodeTexImage');tx.image=bpy.data.images.load(bpy.path.abspath(__import__('os').path.abspath(f'data/{s}-col.png')));tc=nt.nodes.new('ShaderNodeTexCoord');mp=nt.nodes.new('ShaderNodeMapping');mp.inputs['Location'].default_value=(.5,.5,0)
        nt.links.new(tc.outputs['Object'],mp.inputs[0]);nt.links.new(mp.outputs[0],tx.inputs[0]);nt.links.new(tx.outputs[0],b.inputs['Base Color'])
        me.materials.append(mt);ob=bpy.data.objects.new(s,me);sc.collection.objects.link(ob);cur=s
    A,E=math.radians(az),math.radians(el);d=__import__('mathutils').Vector((math.sin(A)*math.cos(E),math.cos(A)*math.cos(E),math.sin(E)))
    so.rotation_euler=d.to_track_quat('Z','Y').to_euler();sun.energy=pw;sun.color=col;bg.inputs[1].default_value=sky
    sc.render.filepath=__import__('os').path.abspath(f'bake/{s}-{l}.png');bpy.ops.render.render(write_still=True);print('DONE',j,flush=True)
