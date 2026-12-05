
(() => {
  'use strict';
  const section=document.querySelector('#feedbacks.feline-reviews');
  if(!section)return;
  section.classList.add('fb-ready');
  section.querySelectorAll('[data-review-expand]').forEach(button=>{
    button.hidden=false;
    button.addEventListener('click',()=>{
      const card=button.closest('.fb-card');
      const expanded=card.classList.toggle('is-expanded');
      button.setAttribute('aria-expanded',String(expanded));
      button.textContent=expanded?'Mostrar menos':'Ler mais';
    });
  });
  const more=section.querySelector('#fb-more-reviews');
  const toggle=section.querySelector('#fb-more-toggle');
  if(more&&toggle){
    more.hidden=true;
    toggle.hidden=false;
    toggle.addEventListener('click',()=>{
      more.hidden=!more.hidden;
      toggle.setAttribute('aria-expanded',String(!more.hidden));
      toggle.textContent=more.hidden?'Ver mais 3 depoimentos':'Mostrar menos depoimentos';
      section.querySelector('#fb-review-status').textContent=more.hidden?'4 depoimentos em destaque.':'7 depoimentos em destaque.';
    });
  }
})();
