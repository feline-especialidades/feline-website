
    (() => {
      'use strict';
      const buttons = Array.from(document.querySelectorAll('.pdf-faq-filter'));
      const questions = Array.from(document.querySelectorAll('.hotel-question'));
      buttons.forEach(button => button.addEventListener('click', () => {
        buttons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
        const category = button.dataset.faqFilter;
        let visible = 0;
        questions.forEach(question => {
          question.hidden = category !== 'all' && question.dataset.faqCategory !== category;
          if (question.hidden) question.open = false;
          else visible++;
        });
        document.querySelector('#faq-status').textContent = visible === 1 ? '1 pergunta neste assunto.' : visible + ' perguntas neste assunto.';
      }));
    })();
  