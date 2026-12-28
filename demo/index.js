import createWorkerBox from 'workerboxjs';
import debounce from 'debounce';
import { EditorView, basicSetup } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { EditorState } from '@codemirror/state';

new EditorView({
  doc: `
const scope = {
  name: 'Mark',

  getFullName: (first, last) => \`\${first} \${last}\`,

  clearToolbar: () => {
    toolbar.replaceChildren();
  },

  addToolbarButton: (title, onClick) => {
    if (typeof onClick !== 'function') throw new TypeError('Expected a click handler');
    const element = document.createElement('button');
    element.textContent = title;
    element.addEventListener('click', () => {
      timesCalled = timesCalled + 1;
      onClick(timesCalled);
    });
    toolbar.appendChild(element);
  },

  addMessage: (message) => {
    const element = document.createElement('li');
    element.textContent = message;
    messages.appendChild(element);
  }
}
`.slice(1),
  extensions: [basicSetup, javascript(), EditorState.readOnly.of(true)],
  parent: document.querySelector('#scopePreview')
});

const codeInput = document.querySelector('#codeInput');
const editor = new EditorView({
  extensions: [basicSetup, javascript()],
  doc: `
// Let's clear our example toolbar between runs
clearToolbar();

// Scoped function calls can have arguments
addToolbarButton('Add Message', (timesCalled) => {
  console.log('Add message has been called', timesCalled, 'times');
  const time = (new Date()).toLocaleTimeString();
  addMessage(\`\${name}: \${time}\`);
});

// Note all functions are converted to promises
const fullName = await getFullName('Mark', 'Wylde');
console.log(fullName);

// You can define new functions
function add (a, b) {
  return a + b;
}

// And return the answer to be returned after execution
return add(1, 2);
  `.slice(1),
  parent: codeInput
});

const codeOutput = document.querySelector('#codeOutput');

const development = process.env.NODE_ENV === 'development';
const boxOptions = {
  serverUrl: development ? 'https://localhost:8002/' : 'https://sandbox.workerbox.net/',
  appendVersion: !development,
  networkAccess: false,
  timeout: 5000,
  callbackTimeout: 5000
};

const toolbar = document.querySelector('#toolbar');
const messages = document.querySelector('#messages');

let instance;
let revision = 0;
async function execute () {
  const current = ++revision;
  instance?.destroy();
  toolbar.replaceChildren();
  let timesCalled = 0;
  const code = editor.state.doc.toString();
  const scope = {
    name: 'Mark',

    getFullName: (first, last) => `${first} ${last}`,

    clearToolbar: () => {
      toolbar.replaceChildren();
    },

    addToolbarButton: (title, onClick) => {
      if (typeof onClick !== 'function') throw new TypeError('Expected a click handler');
      const element = document.createElement('button');
      element.textContent = title;
      element.addEventListener('click', () => {
        timesCalled = timesCalled + 1;
        onClick(timesCalled).catch(error => {
          if (current === revision) codeOutput.textContent = String(error);
        });
      });
      toolbar.appendChild(element);
    },

    addMessage: (message) => {
      const element = document.createElement('li');
      element.textContent = message;
      messages.appendChild(element);
    }
  };

  try {
    const box = await createWorkerBox(boxOptions);
    if (current !== revision) return box.destroy();
    instance = box;
    const result = await box.run(code, scope);
    if (current === revision) codeOutput.textContent = String(result);
  } catch (error) {
    if (current === revision) codeOutput.textContent = String(error);
  }
}
execute();
const executeDebounce = debounce(execute, 500);
codeInput.addEventListener('input', executeDebounce);
codeInput.addEventListener('change', executeDebounce);
codeInput.addEventListener('keypress', executeDebounce);
codeInput.addEventListener('keyup', executeDebounce);
codeInput.addEventListener('paste', executeDebounce);
