const $ = id => document.getElementById(id);
$('grant').onsubmit = async e => {
  e.preventDefault();
  const send = e.submitter; send.disabled = true;
  try {
    const res = await fetch('/api/grant', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: $('key').value }) });
    const r = await res.json();
    $('out').textContent = res.ok ? `Код: ${r.code}. Вопросов: ${r.questions}, дней с первого вопроса: ${r.days}.`
      : res.status === 403 ? 'Неверный ключ.' : 'Не получилось. Повторите позже.';
  } catch { $('out').textContent = 'Нет связи с сервером.'; }
  send.disabled = false;
};
