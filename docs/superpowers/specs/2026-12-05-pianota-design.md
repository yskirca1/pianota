# Pianota — Tasarım Belgesi

Tarih: 2026-12-05
Durum: Taslak (onay bekliyor)

## 1. Amaç ve neden

Nota okumayı bilmeyen biri evdeki gerçek orgun (elektronik klavye) önüne oturur, telefonu nota sehpasına koyar, uygulamadan tanıdığı bir şarkıyı seçer ve ekrana bakarak o şarkıyı **ilk denemede baştan sona çalabilir**. Telefon mikrofonla orgu dinler ve her notada doğru mu yanlış mı çaldığını söyler.

Şarkılar herkesin bildiği parçalardır: Reels'te ve meme'lerde kullanılan müzikler, anime müzikleri, dizi ve film müzikleri, klasikler. Hedef bir piyano kursu değil, "açtım, baktım, çaldım" deneyimi.

İlk kullanıcılar ev halkı. Uygulama şimdilik internette yayınlanmayacak. Çok beğenilirse ileride Google Play'e konması düşünülebilir.

## 2. Hedefler

- Nota bilmeyen biri, ekrandaki tuş gösterimini takip ederek bir şarkıyı ilk denemede çalabilmeli.
- Telefon, mikrofonla orgu dinleyip her notanın doğru/yanlış olduğunu anlık göstermeli.
- Her şarkının birden fazla çalma seçeneği olmalı: **sağ el (melodi)**, **sol el (eşlik)**, **iki el**.
- Şarkılar kategorilere ayrılmalı, el seçeneğine göre filtrelenebilmeli.
- Başlangıçta yaklaşık **50 şarkı** olmalı.
- iPhone'da da Android'de de çalışmalı.

## 3. Hedef olmayanlar (şimdilik)

- Nota okumayı (porte) öğretmek.
- Hesap, giriş, bulut senkronizasyonu.
- Kullanıcının kendi şarkısını eklemesi.
- Uygulama mağazasında yayın.
- Orgu kabloyla (USB-MIDI) bağlamak. Kullanıcı mikrofonla dinlemeyi seçti.

## 4. Başarısızlık sayılacak durumlar (anti-hedefler)

- Kullanıcı doğru tuşa bastığı halde uygulamanın sık sık "yanlış" demesi. Öğrenen kişi hızla soğur. Algılama güvenilirliği her şeyden önce gelir.
- Ekrandaki tuşun orgdaki hangi tuşa denk geldiğinin anlaşılmaması.
- Şarkılarda yanlış notalar olması. Şarkı kulağa tanıdık gelmezse uygulamanın anlamı kalmaz.
- Ritim baskısının ilk denemeyi imkânsız kılması.

## 5. Kısıtlar

- **Giriş yalnızca telefon mikrofonu.** Org hoparlöründen çıkan ses dinlenir. Ortam gürültüsü, orgun otomatik eşlik/ritim özellikleri ve akorlar algılamayı zorlaştırır.
- Ev ortamı. Telefon orgun nota sehpasında, yaklaşık 30–80 cm mesafede durur.
- Org modeli bilinmiyor. Tuş sayısı modele göre değişir (genelde 61, bazen 49 ya da 76).
- Arayüz dili Türkçe.
- **Telif:** Meme, anime ve pop şarkılarının melodileri telifle korunur. Kişisel ve ev içi kullanım için sorun beklenmiyor. Yayın düşünülürse şarkı listesi yeniden ele alınacak. Bu yüzden şarkılar koddan ayrı veri dosyalarında durmalı ve kolayca çıkarılıp değiştirilebilmeli.

## 6. Yaklaşımlar

| Yol | Artısı | Eksisi |
|---|---|---|
| **Web uygulaması (PWA)** — seçildi | iPhone ve Android'de çalışır. Kurulum yok, bir bağlantıyla açılır, ana ekrana eklenebilir. İleride Android için paketlenip (TWA/Capacitor) Play'e konabilir. | Ses gecikmesi yerel uygulamaya göre biraz fazla. iOS Safari'nin ses tarafında bazı tuhaflıkları var. |
| Sadece iPhone uygulaması (Swift) | En düşük gecikme, en güvenilir mikrofon. | Sadece iPhone. Mağazasız kurulum ücretsiz hesapla 7 günde bir yenilenmeli. |
| Çapraz platform yerel uygulama (Flutter) | İki platform, yerel performans. | Kurulumu ve geliştirmesi ağır. Mikrofon tarafı her platformda ayrı uğraş ister. |

**Seçim: web uygulaması.** Kullanıcı ileride gerçek telefon uygulamasını tercih edebileceğini, şimdilik web ile deneyip sonuca göre devam etmek istediğini söyledi. Bekleme modunda gecikme pek hissedilmez. Şarkı verisi ve tasarım ileride yerel uygulamaya aynen taşınabilir.

## 7. Kararlaştırılanlar

### 7.1 Çalma deneyimi
- Ekranda notalar yukarıdan aşağı akar. Alttaki ekran klavyesinde basılacak tuş yanar. Nota bilgisi gerekmez.
- **Bekleme modu (varsayılan):** Şarkı, doğru nota(lar) çalınana kadar bekler. Ritim baskısı yoktur.
- **Ritimle çal modu:** Şarkı kendi temposunda akar, kullanıcı yetişmeye çalışır. Şarkıyı öğrendikten sonrası için.
- Her notada anlık doğru/yanlış geri bildirimi verilir (renk ve kısa işaret).
- İki el aynı ekranda iki ayrı renkle gösterilir (örneğin sağ el mavi, sol el turuncu).

### 7.2 El seçenekleri
- Her şarkıda en az **sağ el (melodi)** versiyonu bulunur.
- Uygun şarkılarda **sol el (eşlik)** ve **iki el** versiyonları da bulunur.
- İlk sürümde sol el, akor değil **tek bas notaları** (gerekirse iki notalık oktav) çalar. Hem nota bilmeyen biri için kolaydır hem mikrofon algılaması güvenilir kalır. Akorlu eşlik ileride "zor" versiyon olarak eklenebilir. *(Benim kararım.)*
- İki elli bir şarkı açıldığında kullanıcı sadece bir elin kısmını seçip çalışabilir.
- Şarkı listesi "tek el" / "iki el" diye filtrelenebilir.

### 7.3 Klavye eşleştirme
- İlk açılışta (ve ayarlardan istendiğinde) kullanıcıdan orgun **en soldaki** ve **en sağdaki** tuşuna basması istenir. Nota bilmeyen biri bu tuşları kolayca bulur. Uygulama bu iki sesten orgun tuş aralığını (49/61/76 tuş) ve oktav kaymasını çıkarır, ekran klavyesini orgla birebir aynı gösterir. *(Benim kararım.)*
- Bazı org sesleri bir oktav kaymış duyulur. Doğru nota yanlış oktavda çalınırsa kabul edilir, ama "bir üst/alt tuş grubunda" diye ipucu gösterilir. *(Benim kararım.)*
- Şarkılar 49 tuşluk aralığa sığacak şekilde yazılır. Böylece her orgda çalınabilir. *(Benim kararım.)*

### 7.4 Algılama
- Mikrofonla dinlenir.
- Uygulama o an hangi notaların çalınması gerektiğini bildiği için "ne çalındı?" diye sormaz, **"beklenen notalar duyuluyor mu?"** diye kontrol eder. Bu, iki el / akor durumunda işi çok kolaylaştırır.
- Tek notada neredeyse hatasız, iki elde ara sıra yanılabilir bir algılama beklenir. Bu, gerçek orgda erken test edilmeli (bkz. 8).
- **"Yanlış" ne zaman denir:** Sadece beklenenden farklı bir nota net ve kararlı şekilde duyulduğunda. Belirsiz durumda uygulama "yanlış" demez, beklemeye devam eder. Yanlış yere "yanlış" demek, yanlışı kaçırmaktan çok daha kötüdür. *(Benim kararım, bkz. anti-hedef 1.)*
- **İki elde aynı anda çalınacak notalar:** Bekleme modunda bu notaların aynı anda basılması gerekmez. Kısa bir süre içinde (yaklaşık 1 saniye) hepsi duyulursa doğru sayılır. *(Benim kararım.)*

### 7.5 Şarkılar
- Başlangıçta ~50 şarkı. Kullanıcı listeyi bana bıraktı.
- Kategoriler (öneri, dağılım uygulayıcıya kalmış):
  - **Meme & Reels** — ör. Never Gonna Give You Up, Megalovania, Tetris teması, Coffin Dance
  - **Anime** — internette en çok çalınan/aranan piyano parçaları; ör. Attack on Titan, One Piece, Naruto, Demon Slayer, Your Name / Spirited Away
  - **Dizi & Film** — ör. Dexter jeneriği, Game of Thrones, Harry Potter, Pirates of the Caribbean
  - **Klasik** — ör. Türk Marşı (Rondo alla Turca), Für Elise, Ode to Joy
  - **Türkiye'de herkesin bildiği** — çocuk şarkıları, bilinen melodiler, jenerikler
- **Şarkı uzunluğu:** Her şarkı önce herkesin tanıdığı akılda kalan bölümüyle (yaklaşık 30–60 sn) gelir. Uygun şarkılara ayrıca "tam hali" seçeneği eklenir. İlk sürümde 50 şarkının hepsi kısa haliyle hazırlanır, tam haller zamanla eklenir. *(Kullanıcı onayladı.)*
- Her şarkıda bir **"dinle"** düğmesi bulunur. Kullanıcı şarkının doğru yazıldığını orgda çalmadan önce kulağıyla kontrol edebilir. Yanlış nota bildirirse düzeltilir.
- Şarkılar koddan ayrı, okunabilir veri dosyalarında tutulur (bkz. 5, telif).
- Yanlış nota bildirimleri ev içinde sözlü olarak yapılır, düzeltme veri dosyasında yapılır. Uygulama içinde bildirim özelliği yok. *(Benim kararım.)*
- Şarkılar mümkün olduğunca beyaz tuşlarda kalacak şekilde ton değiştirilebilir (transpoze) ve sadeleştirilebilir. Melodi aynı tanınır kalır. *(Benim kararım.)*

### 7.6 İlerleme
- Hesap yok. Hangi şarkının hangi versiyonunun bitirildiği ve doğruluk oranı telefonda saklanır (benim kararım: basit yıldız/yüzde gösterimi).

## 8. Uygulayıcıya kalanlar

- Kullanılacak web teknolojileri ve kütüphaneler (çerçeve, ses analizi yöntemi, ses sentezi).
- Şarkı veri formatı. Dosyalar insan tarafından okunup düzeltilebilir olmalı.
- Şarkıların hangi kaynaklardan ve nasıl hazırlanacağı, notaların doğruluğunun nasıl kontrol edileceği.
- Algılama eşikleri, gürültü filtreleme ve iOS Safari uyumluluğu.
- Görsel stil ve renkler (arayüz Türkçe, telefonda dikey/yatay kullanım).
- Uygulamanın telefonlara nasıl ulaştırılacağı (barındırma). Mikrofon izni için HTTPS gerekir.
- **İlk aşama:** Tam uygulamadan önce, gerçek orgda mikrofon algılamasını tek nota ve iki el için ölçen basit bir deneme sürümü. Geliştiricinin orga erişimi yok. Testi ev halkı kendi telefonlarıyla yapar ve deneme ekranı sonucu (kaç nota doğru algılandı, kaç "yanlış" yanlışlıkla verildi) basit bir özet olarak gösterir, kullanıcı bunu aktarır. *(Benim kararım.)*
- **Geçme ölçütü** *(benim kararım)*: tek elde doğru notaların en az %95'i algılanmalı, haksız "yanlış" en fazla %1 olmalı. İki elde en az %85 algılanmalı. Tek el ölçütü geçilemezse proje durur ve 7.4 (mikrofon kararı) kullanıcıyla yeniden ele alınır. Sadece iki el ölçütü geçilemezse iki el modu "deneysel" etiketiyle sunulur.
