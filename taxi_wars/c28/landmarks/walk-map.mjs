/** Query walkable surfaces without parsing or raycasting the full room on the device. */
export function makeWalkMap(layout,bytes){
  const raw=bytes instanceof ArrayBuffer?bytes:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  const data=new Int16Array(raw),[nx,nz]=layout.size,[x0,z0]=layout.origin;
  if(data.length!==nx*nz*2)throw new Error('Walking map is incomplete.');
  function floorAt(x,z,previous,stepLimit=.34){
    const ix=Math.round((x-x0)/layout.step),iz=Math.round((z-z0)/layout.step);
    if(ix<0||iz<0||ix>=nx||iz>=nz)return Math.abs(previous)<stepLimit?0:null;
    const base=(iz*nx+ix)*2;
    const a=data[base]*.01,b=data[base+1]*.01;
    const da=Math.abs(a-previous),db=Math.abs(b-previous);
    return Math.min(da,db)<=stepLimit?(da<=db?a:b):null;
  }
  function move(x,z,foot,dx,dz){
    const limit=.36;
    let height=floorAt(x+dx,z+dz,foot,limit);
    if(height!==null)return [x+dx,height,z+dz];
    height=floorAt(x+dx,z,foot,limit);
    if(height!==null){x+=dx;foot=height;}
    height=floorAt(x,z+dz,foot,limit);
    if(height!==null){z+=dz;foot=height;}
    return [x,foot,z];
  }
  return {floorAt,move};
}
