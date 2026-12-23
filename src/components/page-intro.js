import { phrases } from '../utils/phrases.js';

export function pageIntro({ title, copy = '', seed = 0 }) {
  return `<section class="page-intro"><canvas class="page-intro__field" data-field="${seed}" aria-hidden="true"></canvas><div class="container">
    <div class="page-intro__inner reveal">
      <h1>${phrases(title)}</h1>
      ${copy ? `<p class="page-intro__copy">${copy}</p>` : ''}
    </div>
  </div></section>`;
}
