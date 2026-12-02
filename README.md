# Тесты по конспектам

Вставьте конспект или загрузите TXT в кодировке UTF-8. Сайт составляет до пяти вопросов, считает результат и показывает правильные ответы с объяснениями.

## Запуск в Windows

Понадобятся Python 3.10+ и ключ [Kimi Open Platform](https://platform.kimi.ai/docs/get-your-api-key). Ключ из настроек Kimi Code для Codex относится к другому сервису. Сервер читает ключ Open Platform из переменной окружения `MOONSHOT_API_KEY` и использует модель `kimi-k3.1-pro`.

Откройте PowerShell в папке проекта:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$key = Read-Host "Ключ Kimi Open Platform" -AsSecureString
$env:MOONSHOT_API_KEY = [System.Net.NetworkCredential]::new('', $key).Password
Remove-Variable key
.\.venv\Scripts\python.exe zachet_back.py
```

Откройте в браузере [127.0.0.1:5000](http://127.0.0.1:5000). Текст для генерации передаётся Kimi. Храните ключ в окружении сервера. Для первого запуска используйте локальный адрес.

## Проверки

```powershell
.\.venv\Scripts\python.exe -m unittest -v
```

Тесты подставляют ответ API и проверяют запрос сервера, правильный результат и обработку ошибок. Для проверки с реальной моделью запустите сайт с ключом, вставьте небольшой конспект и сверяйте каждый ответ с исходным текстом.
