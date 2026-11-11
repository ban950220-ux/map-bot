// Read-only controller diagnostic. A fixed version ack is not authentication or
// a cryptographic hash of the active script. No arbitrary reply data is exposed.
export const expectedSwVersion='map-browser-network-v1-20261110';
export function probeControllerVersion(controller,Channel=MessageChannel,timeoutMs=2000){
  if(!controller)return Promise.resolve({status:'none'});
  return new Promise(resolve=>{
    const channel=new Channel();let done=false;
    const finish=status=>{if(done)return;done=true;clearTimeout(timer);channel.port1.close();channel.port2.close();resolve({status});};
    const timer=setTimeout(()=>finish('unknown'),timeoutMs);
    channel.port1.onmessage=event=>{
      if(event.data?.type!=='MAP_SW_VERSION_ACK')return;
      finish(event.data.version===expectedSwVersion?'matched':'mismatch');
    };
    channel.port1.onmessageerror=()=>finish('error');
    try{controller.postMessage({type:'MAP_SW_VERSION_QUERY'},[channel.port2]);}catch{finish('error');}
  });
}
