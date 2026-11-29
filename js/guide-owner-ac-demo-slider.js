
(function(){
  const root=document.querySelector('#ac');
  if(!root)return;
  const slider=root.querySelector('.ac-demo-slider');
  const dot=root.querySelector('.ac-slider-dot');
  const bubble=root.querySelector('.ac-bubble');
  const status=root.querySelector('#acDemoStatus');
  const request=root.querySelector('.ac-request-btn');
  if(!slider||!dot||!bubble||!status||!request)return;

  const CURRENT=20.0;
  const MIN=18.0;
  const MAX=22.0;

  function update(){
    const value=Number(slider.value);
    const pct=((value-MIN)/(MAX-MIN))*100;
    const delta=value-CURRENT;
    const colour=delta>0?'#d94f49':delta<0?'#2878d3':'#73869a';

    dot.style.left=pct+'%';
    dot.style.background=colour;
    bubble.style.left=pct+'%';
    bubble.style.background=colour;
    bubble.textContent=value.toFixed(1)+'°C';

    request.textContent='Request '+value.toFixed(1)+'°C →';
    request.style.background=colour;
    request.style.boxShadow='0 3px 8px '+(delta>0?'rgba(217,79,73,.18)':delta<0?'rgba(40,120,211,.18)':'rgba(115,134,154,.12)');
    request.disabled=Math.abs(delta)<0.001;
    request.setAttribute('aria-disabled',String(request.disabled));

    status.textContent=delta>0
      ? 'Heating target · '+value.toFixed(1)+'°C'
      : delta<0
        ? 'Cooling target · '+value.toFixed(1)+'°C'
        : 'Target matches the current setpoint';
    status.style.color=colour;
    root.querySelector('.ac-pro-target')?.style.setProperty('--target-colour',colour);
    slider.setAttribute('aria-valuetext',value.toFixed(1)+' degrees Celsius');
  }

  function step(change){
    const next=Math.max(MIN,Math.min(MAX,Number(slider.value)+change));
    slider.value=next.toFixed(1);
    update();
  }

  slider.addEventListener('input',update);
  slider.addEventListener('change',update);
  root.querySelector('.ac-demo-minus')?.addEventListener('click',()=>step(-0.5));
  root.querySelector('.ac-demo-plus')?.addEventListener('click',()=>step(0.5));
  update();
})();
