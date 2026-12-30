# XERSSZZ TCP Kontrol Paneli

Free Fire TCP botunun (XERSSZZ) gerçek bağlantı kodlarını kullanan yönetim paneli.
Panel yalnızca canlı modda çalışır: `backend/` altındaki Python köprüsü açıkken gerçek hesap
girişi, TCP soketi, takım kurma, davet, arkadaşlık isteği ve emote gönderimi aktif olur.
Köprü çalışmıyorsa panel bağlantı hatası verir, sahte sonuç üretmez.

## Klasörler

- `index.html`, `assets/` — panel arayüzü (statik, bağımlılık yok)
- `backend/bridge.py` — gerçek TCP köprüsü (bot kodundan türetilmiş)
- `backend/botcore/login_engine.py` — OAuth + MajorLogin + GetLoginData giriş motoru
- `backend/botcore/xC4.py` — protobuf paket üreticileri (takım, davet, emote)
- `backend/server.py` — HTTP API

## Yerelde çalıştırma

```bash
pip install -r backend/requirements.txt
PORT=8080 python3 backend/server.py      # API
python3 -m http.server 4173              # panel (ayrı terminalde)
```

Panel `http://127.0.0.1:4173` adresinde açılır, API'yi `http://127.0.0.1:8080` üzerinde arar.

## API uçları

| Yöntem | Yol | Gövde |
| --- | --- | --- |
| POST | `/api/login` | `{ "uid", "password", "region" }` |
| POST | `/api/team` | `{ "uids": [...], "emote_id", "friend", "invite", "emote", "wait", "size" }` |
| POST | `/api/emote` | `{ "uid", "emote_id" }` |
| GET | `/api/job/{id}` | — |
| GET | `/api/status` | — |
| POST | `/api/logout` | — |

`/api/team` ve `/api/emote` işi arka planda başlatıp `job` kimliği döndürür; panel bu kimliği
sorgulayarak gerçek paket loglarını satır satır gösterir.

## Gerçek bağlantı akışı

1. `login_engine.do_login` → OAuth, MajorLogin, GetLoginData (gerçek hesap doğrulaması)
2. `build_ob56_online_auth` → online soket kimlik paketi
3. `asyncio.open_connection` → Free Fire online sunucusuna TCP bağlantısı + kalp atışı
4. `xC4.CreateNewSquad`, `xC4.ChangeSquadSize`, `xC4.SendInvite`, `xC4.Emote_k` → gerçek paketler
5. `RequestAddingFriend` → gerçek arkadaşlık isteği

Hiçbir adım simüle edilmez; sunucudan dönen hata panele aynen yazılır.

## Notlar

- Demo modu yoktur; tüm işlemler gerçek TCP paketi gönderir.

- Kadro 5 kişiliktir: bot kurucu olarak odada durur, panele en fazla 4 oyuncu ID'si girilir.
- Karşılama mesajı anahtarı kapalıdır (sohbet soketi gerektirir).
- Gerçek sunucuya bağlanmak için bot hesabının UID ve şifresi gerekir.
