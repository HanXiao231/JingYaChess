// One engine per queue. Foreground requests can bypass paused background work.
function analysisQueue(run) {
  const waiting=[], cache=new Map();
  let active=null, classroom=false, manual=false, completed=0, hits=0, failed=0, duration=0;
  const paused=()=>classroom||manual;
  async function pump(){
    if(active)return;
    const index=waiting.findIndex(x=>!x.job.background||!paused());
    if(index<0)return;
    const [entry]=waiting.splice(index,1);
    active=entry;
    const start=Date.now();
    try{
      const result=await run(entry.job);
      if(result?.length){
        if(cache.size>=64)cache.delete(cache.keys().next().value);
        cache.set(entry.key,{time:Date.now(),result});
      }
      completed++;duration+=Date.now()-start;
      entry.resolve(result);
    }catch(err){failed++;entry.reject(err)}
    finally{active=null;pump()}
  }
  return {
    request(job){
      const key=JSON.stringify([job.position,job.depth,job.ms,job.multi,job.restrict,job.resources]);
      const cached=cache.get(key);
      if(cached&&Date.now()-cached.time<600000){hits++;return Promise.resolve(cached.result)}
      if(waiting.length>=40)return Promise.reject(Error("任务队列已满 / Queue full"));
      return new Promise((resolve,reject)=>{waiting.push({key,job,resolve,reject});pump()});
    },
    stop(){for(const item of waiting.splice(0))item.reject(Error("Stopped"))},
    clear(){cache.clear()},
    pause(on){manual=!!on;pump()},
    classroom(on){classroom=!!on;pump()},
    info(){return {paused:paused(),manual,running:!!active,waiting:waiting.length,hits,failed,completed,cache:cache.size,eta:completed&&waiting.length?Math.ceil(duration/completed*waiting.length/1000):null}},
  };
}
module.exports={analysisQueue};
