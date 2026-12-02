# Тесты по конспектам

Вставьте конспект или загрузите TXT в кодировке UTF-8. Сайт составляет до пяти вопросов, считает результат и показывает правильные ответы с объяснениями.

## Запуск в Windows

Понадобятся Python 3.10+ и ключ авторизации из [проекта GigaChat API](https://developers.sber.ru/docs/ru/gigachat/individuals-quickstart). Сервер обменивает ключ из `GIGACHAT_CREDENTIALS` на временный токен. По умолчанию он использует доступ для физлиц `GIGACHAT_API_PERS` и модель `GigaChat-2-Max`. Для другого типа проекта или доступной модели задайте `GIGACHAT_SCOPE` и `GIGACHAT_MODEL`.

Для проверки соединения GigaChat использует [сертификаты НУЦ Минцифры](https://developers.sber.ru/docs/ru/gigachat/certificates). Если сертификата нет в системном хранилище, скачайте его с официального сайта и укажите абсолютный путь к PEM-файлу в `GIGACHAT_CA_BUNDLE`. Приложение использует этот файл только при подключении к API.

Откройте PowerShell в папке проекта:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$key = Read-Host "Ключ авторизации GigaChat API" -AsSecureString
$env:GIGACHAT_CREDENTIALS = [System.Net.NetworkCredential]::new('', $key).Password
Remove-Variable key
.\.venv\Scripts\python.exe zachet_back.py
```

Откройте в браузере [127.0.0.1:5000](http://127.0.0.1:5000). Текст для генерации передаётся GigaChat. Храните ключ в окружении сервера. Для первого запуска используйте локальный адрес.

## Проверки

```powershell
.\.venv\Scripts\python.exe -m unittest -v
```

Тесты подставляют ответы на запросы авторизации и генерации. Для проверки с реальной моделью запустите сайт с ключом, вставьте небольшой конспект и сверьте правильные ответы с исходным текстом.
