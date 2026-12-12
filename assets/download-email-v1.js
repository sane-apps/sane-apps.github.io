(() => {
    const script = document.currentScript;
    const product = script.dataset.product;
    const trial = !['sanesales', 'sanevideo'].includes(product);
    const host = document.createElement('div');
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = `
        <style>
            details {margin:6px auto;max-width:360px;font:16px/1.45 system-ui,sans-serif}
            summary {color:#86e6ff;text-decoration:underline;cursor:pointer;padding:10px 0}
            form {text-align:left;background:#101c2d;color:#fff;border:1px solid #46617b;border-radius:14px;padding:16px}
            input[type=email],select,button {display:block;width:100%;box-sizing:border-box;border-radius:8px;
                border:1px solid #8198b5;font:inherit;min-height:44px;margin:5px 0 12px;padding:8px}
            button {background:#89e5ff;color:#081425;font-weight:650;cursor:pointer;margin-top:14px}
            button:disabled {opacity:.7}
            input[type=checkbox] {width:18px;height:18px;vertical-align:middle}
            a {color:#86e6ff}
            output {display:block;margin-top:8px}
        </style>
        <details>
            <summary>Email me a download link</summary>
            <form method="post">
                ${product === 'bundle' ? '<label>Choose a trial<select name="app"><option value="saneclip">SaneClip</option><option value="saneclick">SaneClick</option><option value="sanehosts">SaneHosts</option></select></label>' : ''}
                <label>Email address<input type="email" autocomplete="email" required maxlength="254"></label>
                <label><input type="checkbox" required> Email me the download link${trial ? ' and a reminder on day 10 of my trial' : ''}.</label>
                <button>Request email</button>
                <a href="https://saneapps.com/privacy#downloads">How I use your email</a>
            </form>
            <output role="status"></output>
        </details>`;
    const form = root.querySelector('form');
    const status = root.querySelector('output');
    const button = form.querySelector('button');
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        status.textContent = 'Saving your request…';
        const data = {
            product: form.elements.app?.value || product,
            page: location.pathname === '/download' ? 'download' : product === 'bundle' ? 'bundle' : 'home',
            email: form.querySelector('[type=email]').value,
            consent: form.querySelector('[type=checkbox]').checked
        };
        try {
            const response = await fetch('https://email-api.saneapps.com/download-opt-in', {
                method: 'POST', credentials: 'omit', signal: AbortSignal.timeout(10000),
                headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)
            });
            if (response.status === 400) {
                status.textContent = 'Check your email address and try again.';
                return;
            }
            if (!response.ok || !(await response.json()).ok) throw new Error();
            form.reset();
            form.hidden = true;
            status.textContent = 'Request saved. You can download now using the link above.';
        } catch {
            status.textContent = 'I couldn’t save your request. Try again or download directly.';
        } finally {
            button.disabled = false;
        }
    });
    script.before(host);
})();
