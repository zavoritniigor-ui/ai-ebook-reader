// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* saved-links.js — «Мої посилання»: збережені QR-коди й адреси сторінок із вправами (власник, 2026-11-21: «в застосунку
 * мати закладку зі збереженими QR-кодами сайтів або їхніх сторінок, де знаходяться ті вправи, які мені цікаві, і на
 * які я в будь-який момент можу перейти»).
 *
 * Звідки беруться: ☆ на рамці QR-коду сторінки PDF (js/pdf-qr.js) — разом із книгою й сторінкою, де код надруковано;
 * або адреса, вставлена вручну у вкладці. Де видно: третя вкладка полиці «Мої книги» (js/book-shelf.js — стартовий
 * екран і вікно бібліотеки). Посилання відкривається звичайним <a target=_blank> (місце в книзі запам'ятовується,
 * rememberReadingSpot); «📖» відкриває книгу на сторінці з цим QR-кодом. Лише http(s). Список лежить у localStorage
 * (reader_saved_links) і синхронізується між пристроями як налаштування (js/sync.js SYNC_SETTINGS).
 */
Object.assign(I18N, {
    shelfLinks: { uk: 'Посилання', en: 'Links', fr: 'Liens', ru: 'Ссылки', zh: '链接', ko: '링크', hi: 'लिंक', ga: 'Naisc', es: 'Enlaces' },
    linksEmpty: { uk: 'Тут будуть сайти й сторінки з вправами. Натисніть «+ Додати» або ☆ на рамці QR-коду в книзі.', en: 'Sites and exercise pages will be here. Tap «+ Add» or ☆ on a QR code frame in a book.', fr: "Les sites et pages d'exercices apparaîtront ici. Touchez « + Ajouter » ou ☆ sur le cadre d'un code QR dans un livre.", ru: 'Здесь будут сайты и страницы с упражнениями. Нажмите «+ Добавить» или ☆ на рамке QR-кода в книге.', zh: '这里会显示网站和练习页面。点按「+ 添加」或书中二维码框上的 ☆。', ko: '사이트와 연습 페이지가 여기에 표시됩니다. «+ 추가» 또는 책의 QR 코드 테두리에서 ☆ 를 누르세요.', hi: 'यहाँ साइटें और अभ्यास पृष्ठ होंगे। «+ जोड़ें» या किताब में QR कोड के फ्रेम पर ☆ दबाएँ।', ga: 'Beidh suíomhanna agus leathanaigh chleachtaí anseo. Brúigh «+ Cuir leis» nó ☆ ar fhráma cód QR i leabhar.', es: 'Aquí estarán los sitios y páginas de ejercicios. Toca «+ Añadir» o ☆ en el marco de un código QR de un libro.' },
    linksNewTitle: { uk: 'Нове посилання', en: 'New link', fr: 'Nouveau lien', ru: 'Новая ссылка', zh: '新链接', ko: '새 링크', hi: 'नया लिंक', ga: 'Nasc nua', es: 'Nuevo enlace' },
    linksUrlLabel: { uk: 'Адреса сайту', en: 'Site address', fr: 'Adresse du site', ru: 'Адрес сайта', zh: '网站地址', ko: '사이트 주소', hi: 'साइट का पता', ga: 'Seoladh an tsuímh', es: 'Dirección del sitio' },
    linksNameLabel: { uk: 'Назва (підставляється з адреси)', en: 'Name (filled in from the address)', fr: "Nom (repris de l'adresse)", ru: 'Название (подставляется из адреса)', zh: '名称（根据地址自动填写）', ko: '이름 (주소에서 자동 입력)', hi: 'नाम (पते से भरा जाता है)', ga: 'Ainm (ón seoladh)', es: 'Nombre (se toma de la dirección)' },
    linksPaste: { uk: 'Вставити', en: 'Paste', fr: 'Coller', ru: 'Вставить', zh: '粘贴', ko: '붙여넣기', hi: 'चिपकाएँ', ga: 'Greamaigh', es: 'Pegar' },
    linksSave: { uk: 'Зберегти', en: 'Save', fr: 'Enregistrer', ru: 'Сохранить', zh: '保存', ko: '저장', hi: 'सहेजें', ga: 'Sábháil', es: 'Guardar' },
    linksCancel: { uk: 'Скасувати', en: 'Cancel', fr: 'Annuler', ru: 'Отмена', zh: '取消', ko: '취소', hi: 'रद्द करें', ga: 'Cealaigh', es: 'Cancelar' },
    linksTranslated: { uk: 'з перекладом', en: 'with translation', fr: 'avec traduction', ru: 'с переводом', zh: '可翻译', ko: '번역 포함', hi: 'अनुवाद के साथ', ga: 'le haistriúchán', es: 'con traducción' },
    linksAdd: { uk: '+ Додати', en: '+ Add', fr: '+ Ajouter', ru: '+ Добавить', zh: '+ 添加', ko: '+ 추가', hi: '+ जोड़ें', ga: '+ Cuir leis', es: '+ Añadir' },
    linksBadUrl: { uk: 'Потрібна адреса, що починається з https:// або http://', en: 'An address starting with https:// or http:// is needed', fr: 'Il faut une adresse commençant par https:// ou http://', ru: 'Нужен адрес, начинающийся с https:// или http://', zh: '需要以 https:// 或 http:// 开头的地址', ko: 'https:// 또는 http:// 로 시작하는 주소가 필요합니다', hi: 'https:// या http:// से शुरू होने वाला पता चाहिए', ga: 'Teastaíonn seoladh a thosaíonn le https:// nó http://', es: 'Hace falta una dirección que empiece por https:// o http://' },
    linksOpen: { uk: 'Відкрити ↗', en: 'Open ↗', fr: 'Ouvrir ↗', ru: 'Открыть ↗', zh: '打开 ↗', ko: '열기 ↗', hi: 'खोलें ↗', ga: 'Oscail ↗', es: 'Abrir ↗' },
    linksToBook: { uk: 'До сторінки в книзі', en: 'Go to the page in the book', fr: 'Aller à la page du livre', ru: 'К странице в книге', zh: '转到书中的该页', ko: '책의 해당 페이지로', hi: 'किताब के पृष्ठ पर जाएँ', ga: 'Téigh go dtí an leathanach sa leabhar', es: 'Ir a la página del libro' },
    linksRemove: { uk: 'Прибрати посилання', en: 'Remove the link', fr: 'Retirer le lien', ru: 'Убрать ссылку', zh: '移除链接', ko: '링크 삭제', hi: 'लिंक हटाएँ', ga: 'Bain an nasc', es: 'Quitar el enlace' },
    linksSaved: { uk: 'Збережено в «Мої книги → Посилання»', en: 'Saved to «My books → Links»', fr: 'Enregistré dans « Mes livres → Liens »', ru: 'Сохранено в «Мои книги → Ссылки»', zh: '已保存到「我的书 → 链接」', ko: '«내 책 → 링크»에 저장했습니다', hi: '«मेरी किताबें → लिंक» में सहेजा गया', ga: 'Sábháilte i «Mo leabhair → Naisc»', es: 'Guardado en «Mis libros → Enlaces»' },
    linksUnsaved: { uk: 'Прибрано з посилань', en: 'Removed from links', fr: 'Retiré des liens', ru: 'Убрано из ссылок', zh: '已从链接中移除', ko: '링크에서 삭제했습니다', hi: 'लिंक से हटाया गया', ga: 'Bainte de na naisc', es: 'Quitado de los enlaces' },
    linksDirect: { uk: 'відкривається напряму', en: 'opens directly', fr: "s'ouvre directement", ru: 'открывается напрямую', zh: '直接打开', ko: '직접 열림', hi: 'सीधे खुलता है', ga: 'osclaítear go díreach', es: 'se abre directamente' },
    linksHowTo: { uk: 'Як перекласти на цьому сайті', en: 'How to translate on this site', fr: 'Comment traduire sur ce site', ru: 'Как переводить на этом сайте', zh: '如何在此网站上翻译', ko: '이 사이트에서 번역하는 방법', hi: 'इस साइट पर अनुवाद कैसे करें', ga: 'Conas aistriú ar an suíomh seo', es: 'Cómo traducir en este sitio' },
    linksHowIntro: { uk: 'Цей сайт відкривається напряму, без перекладу дотиком. Панель перекладу можна викликати закладкою: один раз збережіть її, і вона працюватиме на будь-якому сайті.', en: 'This site opens directly, without tap-to-translate. You can bring up the translation panel with a bookmark: save it once and it works on any site.', fr: 'Ce site s\'ouvre directement, sans traduction au toucher. Un favori affiche le panneau de traduction : enregistrez-le une fois, il marche sur n\'importe quel site.', ru: 'Этот сайт открывается напрямую, без перевода касанием. Панель перевода можно вызвать закладкой: сохраните её один раз, и она будет работать на любом сайте.', zh: '此网站直接打开，没有点按翻译。可以用书签调出翻译面板：保存一次，在任何网站上都能用。', ko: '이 사이트는 탭 번역 없이 바로 열립니다. 북마크로 번역 패널을 열 수 있습니다. 한 번 저장하면 어느 사이트에서나 작동합니다.', hi: 'यह साइट सीधे खुलती है, छूकर अनुवाद के बिना। अनुवाद पैनल एक बुकमार्क से खोला जा सकता है: इसे एक बार सहेजें, यह किसी भी साइट पर काम करेगा।', ga: 'Osclaítear an suíomh seo go díreach, gan aistriúchán le tadhall. Is féidir an painéal aistriúcháin a oscailt le leabharmharc: sábháil uair amháin é agus oibreoidh sé ar aon suíomh.', es: 'Este sitio se abre directamente, sin traducción al tocar. Puedes abrir el panel de traducción con un marcador: guárdalo una vez y funcionará en cualquier sitio.' },
    linksBmName: { uk: 'Переклад', en: 'Translate', fr: 'Traduire', ru: 'Перевод', zh: '翻译', ko: '번역', hi: 'अनुवाद', ga: 'Aistrigh', es: 'Traducir' },
    linksHowCopy: { uk: '📋 Скопіювати закладку', en: '📋 Copy the bookmark', fr: '📋 Copier le favori', ru: '📋 Скопировать закладку', zh: '📋 复制书签', ko: '📋 북마크 복사', hi: '📋 बुकमार्क कॉपी करें', ga: '📋 Cóipeáil an leabharmharc', es: '📋 Copiar el marcador' },
    linksHowCopied: { uk: 'Закладку скопійовано', en: 'Bookmark copied', fr: 'Favori copié', ru: 'Закладка скопирована', zh: '书签已复制', ko: '북마크를 복사했습니다', hi: 'बुकमार्क कॉपी हो गया', ga: 'Cóipeáladh an leabharmharc', es: 'Marcador copiado' },
    linksHowOnce: { uk: 'Один раз: зберегти закладку', en: 'Once: save the bookmark', fr: 'Une fois : enregistrer le favori', ru: 'Один раз: сохранить закладку', zh: '一次：保存书签', ko: '한 번: 북마크 저장', hi: 'एक बार: बुकमार्क सहेजें', ga: 'Uair amháin: sábháil an leabharmharc', es: 'Una vez: guardar el marcador' },
    linksHowOnceSteps: { uk: 'Натисніть «Скопіювати закладку».\nУ браузері додайте будь-яку сторінку в закладки (☆ у меню ⋮).\nЗмініть цю закладку: назва {name}, а в поле адреси вставте скопійоване.', en: 'Tap «Copy the bookmark».\nIn the browser, bookmark any page (☆ in the ⋮ menu).\nEdit that bookmark: name it {name} and paste what you copied into the address field.', fr: 'Touchez « Copier le favori ».\nDans le navigateur, ajoutez n\'importe quelle page aux favoris (☆ dans le menu ⋮).\nModifiez ce favori : nommez-le {name} et collez ce que vous avez copié dans le champ de l\'adresse.', ru: 'Нажмите «Скопировать закладку».\nВ браузере добавьте любую страницу в закладки (☆ в меню ⋮).\nИзмените эту закладку: название {name}, а в поле адреса вставьте скопированное.', zh: '点按「复制书签」。\n在浏览器中把任意网页加入书签（⋮ 菜单中的 ☆）。\n编辑这个书签：名称填 {name}，在网址栏粘贴刚才复制的内容。', ko: '«북마크 복사»를 누르세요.\n브라우저에서 아무 페이지나 북마크에 추가하세요 (⋮ 메뉴의 ☆).\n그 북마크를 편집하세요: 이름은 {name}, 주소 칸에는 복사한 내용을 붙여넣으세요.', hi: '«बुकमार्क कॉपी करें» दबाएँ।\nब्राउज़र में कोई भी पेज बुकमार्क करें (⋮ मेनू में ☆)।\nउस बुकमार्क को बदलें: नाम {name} रखें और पते वाले खाने में कॉपी किया हुआ चिपकाएँ।', ga: 'Brúigh «Cóipeáil an leabharmharc».\nSa bhrabhsálaí, cuir leabharmharc ar aon leathanach (☆ sa roghchlár ⋮).\nCuir an leabharmharc sin in eagar: tabhair {name} air agus greamaigh a chóipeáil tú i réimse an tseolta.', es: 'Toca «Copiar el marcador».\nEn el navegador, guarda cualquier página en marcadores (☆ en el menú ⋮).\nEdita ese marcador: ponle el nombre {name} y pega lo copiado en el campo de la dirección.' },
    linksHowEach: { uk: 'Щоразу на сайті', en: 'Each time, on the site', fr: 'À chaque fois, sur le site', ru: 'Каждый раз на сайте', zh: '每次在网站上', ko: '매번 사이트에서', hi: 'हर बार साइट पर', ga: 'Gach uair, ar an suíomh', es: 'Cada vez, en el sitio' },
    linksHowEachSteps: { uk: 'Відкрийте сайт.\nТоркніться адресного рядка й наберіть {name}.\nУ підказках виберіть закладку {name} (зі значком ☆), а не пошук. З\'явиться панель: торкніться слова, щоб побачити переклад.', en: 'Open the site.\nTap the address bar and type {name}.\nIn the suggestions, pick the {name} bookmark (with ☆), not the search. The panel appears: tap a word to see its translation.', fr: 'Ouvrez le site.\nTouchez la barre d\'adresse et tapez {name}.\nDans les suggestions, choisissez le favori {name} (avec ☆), pas la recherche. Le panneau apparaît : touchez un mot pour voir sa traduction.', ru: 'Откройте сайт.\nКоснитесь адресной строки и наберите {name}.\nВ подсказках выберите закладку {name} (со значком ☆), а не поиск. Появится панель: коснитесь слова, чтобы увидеть перевод.', zh: '打开网站。\n点按地址栏，输入 {name}。\n在建议中选择书签 {name}（带 ☆），不要选搜索。面板出现后，点按单词即可看到翻译。', ko: '사이트를 여세요.\n주소창을 누르고 {name}을(를) 입력하세요.\n추천 목록에서 검색이 아니라 ☆ 표시가 있는 {name} 북마크를 고르세요. 패널이 나타나면 단어를 눌러 번역을 보세요.', hi: 'साइट खोलें।\nपता बार छुएँ और {name} लिखें।\nसुझावों में खोज नहीं, बल्कि ☆ वाला बुकमार्क {name} चुनें। पैनल दिखेगा: अनुवाद देखने के लिए किसी शब्द को छुएँ।', ga: 'Oscail an suíomh.\nBrúigh an barra seoltaí agus clóscríobh {name}.\nSna moltaí, roghnaigh an leabharmharc {name} (le ☆), ní an cuardach. Tagann an painéal: brúigh focal chun a aistriúchán a fheiceáil.', es: 'Abre el sitio.\nToca la barra de direcciones y escribe {name}.\nEn las sugerencias, elige el marcador {name} (con ☆), no la búsqueda. Aparece el panel: toca una palabra para ver su traducción.' },
    linksSaveQr: { uk: 'Зберегти в «Мої посилання»', en: 'Save to «My links»', fr: 'Enregistrer dans « Mes liens »', ru: 'Сохранить в «Мои ссылки»', zh: '保存到「我的链接」', ko: '«내 링크»에 저장', hi: '«मेरे लिंक» में सहेजें', ga: 'Sábháil i «Mo naisc»', es: 'Guardar en «Mis enlaces»' },
    linksGroupFrLearn: { uk: 'Французька: уроки й вправи', en: 'French: lessons and exercises', fr: 'Français : leçons et exercices', ru: 'Французский: уроки и упражнения', zh: '法语：课程和练习', ko: '프랑스어: 수업과 연습', hi: 'फ़्रेंच: पाठ और अभ्यास', ga: 'Fraincis: ceachtanna agus cleachtaí', es: 'Francés: lecciones y ejercicios' },
    linksGroupFrAudio: { uk: 'Французька: подкасти й аудіо', en: 'French: podcasts and audio', fr: 'Français : podcasts et audio', ru: 'Французский: подкасты и аудио', zh: '法语：播客和音频', ko: '프랑스어: 팟캐스트와 오디오', hi: 'फ़्रेंच: पॉडकास्ट और ऑडियो', ga: 'Fraincis: podchraoltaí agus fuaim', es: 'Francés: pódcasts y audio' },
    linksGroupFrRead: { uk: 'Французька: читання й книжки', en: 'French: reading and books', fr: 'Français : lecture et livres', ru: 'Французский: чтение и книги', zh: '法语：阅读和图书', ko: '프랑스어: 읽기와 책', hi: 'फ़्रेंच: पढ़ना और किताबें', ga: 'Fraincis: léitheoireacht agus leabhair', es: 'Francés: lectura y libros' },
    linksGroupFrDict: { uk: 'Французька: словники й дієвідміни', en: 'French: dictionaries and conjugation', fr: 'Français : dictionnaires et conjugaison', ru: 'Французский: словари и спряжение', zh: '法语：词典和动词变位', ko: '프랑스어: 사전과 동사 변화', hi: 'फ़्रेंच: शब्दकोश और क्रिया रूप', ga: 'Fraincis: foclóirí agus réimniú', es: 'Francés: diccionarios y conjugación' },
    linksGroupEnLearn: { uk: 'Англійська: уроки й вправи', en: 'English: lessons and exercises', fr: 'Anglais : leçons et exercices', ru: 'Английский: уроки и упражнения', zh: '英语：课程和练习', ko: '영어: 수업과 연습', hi: 'अंग्रेज़ी: पाठ और अभ्यास', ga: 'Béarla: ceachtanna agus cleachtaí', es: 'Inglés: lecciones y ejercicios' },
    linksGroupEnAudio: { uk: 'Англійська: подкасти й аудіо', en: 'English: podcasts and audio', fr: 'Anglais : podcasts et audio', ru: 'Английский: подкасты и аудио', zh: '英语：播客和音频', ko: '영어: 팟캐스트와 오디오', hi: 'अंग्रेज़ी: पॉडकास्ट और ऑडियो', ga: 'Béarla: podchraoltaí agus fuaim', es: 'Inglés: pódcasts y audio' },
    linksGroupEnRead: { uk: 'Англійська: читання й книжки', en: 'English: reading and books', fr: 'Anglais : lecture et livres', ru: 'Английский: чтение и книги', zh: '英语：阅读和图书', ko: '영어: 읽기와 책', hi: 'अंग्रेज़ी: पढ़ना और किताबें', ga: 'Béarla: léitheoireacht agus leabhair', es: 'Inglés: lectura y libros' },
    linksGroupEnDict: { uk: 'Англійська: словники', en: 'English: dictionaries', fr: 'Anglais : dictionnaires', ru: 'Английский: словари', zh: '英语：词典', ko: '영어: 사전', hi: 'अंग्रेज़ी: शब्दकोश', ga: 'Béarla: foclóirí', es: 'Inglés: diccionarios' },
    linksGroupLibrary: { uk: 'Бібліотеки', en: 'Libraries', fr: 'Bibliothèques', ru: 'Библиотеки', zh: '图书馆', ko: '도서관', hi: 'पुस्तकालय', ga: 'Leabharlanna', es: 'Bibliotecas' },
    linksGroupFav: { uk: '❤ Улюблені', en: '❤ Favourites', fr: '❤ Favoris', ru: '❤ Избранное', zh: '❤ 收藏', ko: '❤ 즐겨찾기', hi: '❤ पसंदीदा', ga: '❤ Ceanáin', es: '❤ Favoritos' },
    linksGroupOwn: { uk: 'Мої посилання', en: 'My links', fr: 'Mes liens', ru: 'Мои ссылки', zh: '我的链接', ko: '내 링크', hi: 'मेरे लिंक', ga: 'Mo naisc', es: 'Mis enlaces' },
    linksKindUniv: { uk: 'університет', en: 'university', fr: 'université', ru: 'университет', zh: '大学', ko: '대학교', hi: 'विश्वविद्यालय', ga: 'ollscoil', es: 'universidad' },
    linksKindBroadcaster: { uk: 'громадський мовник', en: 'public broadcaster', fr: 'radiodiffuseur public', ru: 'общественный вещатель', zh: '公共广播机构', ko: '공영 방송', hi: 'सार्वजनिक प्रसारक', ga: 'craoltóir poiblí', es: 'radiotelevisión pública' },
    linksKindGov: { uk: 'державна установа', en: 'government agency', fr: 'organisme public', ru: 'государственное учреждение', zh: '政府机构', ko: '정부 기관', hi: 'सरकारी संस्था', ga: 'gníomhaireacht stáit', es: 'organismo público' },
    linksKindPublisher: { uk: 'видавництво словників', en: 'dictionary publisher', fr: 'éditeur de dictionnaires', ru: 'издательство словарей', zh: '词典出版社', ko: '사전 출판사', hi: 'शब्दकोश प्रकाशक', ga: 'foilsitheoir foclóirí', es: 'editorial de diccionarios' },
    linksKindLibrary: { uk: 'бібліотека', en: 'library', fr: 'bibliothèque', ru: 'библиотека', zh: '图书馆', ko: '도서관', hi: 'पुस्तकालय', ga: 'leabharlann', es: 'biblioteca' },
    linksKindTeacher: { uk: 'сайт викладача', en: 'a teacher\'s site', fr: 'site d\'un professeur', ru: 'сайт преподавателя', zh: '教师的网站', ko: '교사의 사이트', hi: 'शिक्षक की साइट', ga: 'suíomh múinteora', es: 'sitio de un profesor' },
    linksKindSchool: { uk: 'мовна школа', en: 'language school', fr: 'école de langues', ru: 'языковая школа', zh: '语言学校', ko: '어학원', hi: 'भाषा विद्यालय', ga: 'scoil teanga', es: 'escuela de idiomas' },
    linksKindProject: { uk: 'освітній проєкт', en: 'learning project', fr: 'projet éducatif', ru: 'образовательный проект', zh: '教育项目', ko: '교육 프로젝트', hi: 'शैक्षिक परियोजना', ga: 'tionscadal oideachais', es: 'proyecto educativo' },
    linksKindWiki: { uk: 'вільна енциклопедія', en: 'free encyclopedia', fr: 'encyclopédie libre', ru: 'свободная энциклопедия', zh: '自由的百科全书', ko: '자유 백과사전', hi: 'मुक्त विश्वकोश', ga: 'ciclipéid shaor', es: 'enciclopedia libre' },
    linksKindResearch: { uk: 'науковий центр', en: 'research centre', fr: 'centre de recherche', ru: 'научный центр', zh: '研究中心', ko: '연구 센터', hi: 'अनुसंधान केंद्र', ga: 'ionad taighde', es: 'centro de investigación' },
    linksKindCulture: { uk: 'культурна організація', en: 'cultural institution', fr: 'institution culturelle', ru: 'культурная организация', zh: '文化机构', ko: '문화 기관', hi: 'सांस्कृतिक संस्था', ga: 'institiúid chultúrtha', es: 'institución cultural' },
    linksFav: { uk: 'Додати до улюблених', en: 'Add to favourites', fr: 'Ajouter aux favoris', ru: 'Добавить в избранное', zh: '加入收藏', ko: '즐겨찾기에 추가', hi: 'पसंदीदा में जोड़ें', ga: 'Cuir leis na ceanáin', es: 'Añadir a favoritos' },
    linksUnfav: { uk: 'Прибрати з улюблених', en: 'Remove from favourites', fr: 'Retirer des favoris', ru: 'Убрать из избранного', zh: '从收藏中移除', ko: '즐겨찾기에서 삭제', hi: 'पसंदीदा से हटाएँ', ga: 'Bain de na ceanáin', es: 'Quitar de favoritos' },
    linksHide: { uk: 'Прибрати зі списку', en: 'Remove from the list', fr: 'Retirer de la liste', ru: 'Убрать из списка', zh: '从列表中移除', ko: '목록에서 빼기', hi: 'सूची से हटाएँ', ga: 'Bain den liosta', es: 'Quitar de la lista' },
    linksRestore: { uk: 'Повернути прибрані сайти ({n})', en: 'Bring back removed sites ({n})', fr: 'Remettre les sites retirés ({n})', ru: 'Вернуть убранные сайты ({n})', zh: '恢复已移除的网站（{n}）', ko: '뺀 사이트 되돌리기 ({n})', hi: 'हटाई गई साइटें वापस लाएँ ({n})', ga: 'Cuir na suímh a baineadh ar ais ({n})', es: 'Recuperar los sitios quitados ({n})' },
    linksPlain: { uk: 'Без перекладу', en: 'No translation', fr: 'Sans traduction', ru: 'Без перевода', zh: '不翻译', ko: '번역 없이', hi: 'बिना अनुवाद', ga: 'Gan aistriúchán', es: 'Sin traducción' },
    linksPlainTitle: { uk: 'Відкрити сайт напряму, без перекладу дотиком: швидше, аудіо й відео грають як на самому сайті', en: 'Open the site directly, without tap translation: faster, audio and video play as on the site itself', fr: 'Ouvrir le site directement, sans traduction au toucher : plus rapide, l’audio et la vidéo fonctionnent comme sur le site', ru: 'Открыть сайт напрямую, без перевода касанием: быстрее, аудио и видео работают как на самом сайте', zh: '直接打开网站，不使用点按翻译：更快，音频和视频与原网站一样播放', ko: '탭 번역 없이 사이트를 바로 열기: 더 빠르고 오디오와 영상이 원래 사이트처럼 재생됩니다', hi: 'साइट सीधे खोलें, छूकर अनुवाद के बिना: तेज़, ऑडियो और वीडियो साइट की तरह चलते हैं', ga: 'Oscail an suíomh go díreach, gan aistriúchán tadhaill: níos tapúla, seinntear fuaim agus físeán mar ar an suíomh féin', es: 'Abrir el sitio directamente, sin traducción al tocar: más rápido, el audio y el vídeo funcionan como en el propio sitio' },
    linksVisited: { uk: 'відвідано', en: 'visited', fr: 'visité', ru: 'посещено', zh: '已访问', ko: '방문함', hi: 'देखा गया', ga: 'tugadh cuairt', es: 'visitado' },
    linksFromSite: { uk: 'Перевірте назву й натисніть «Зберегти»', en: 'Check the name and tap «Save»', fr: 'Vérifiez le nom et touchez « Enregistrer »', ru: 'Проверьте название и нажмите «Сохранить»', zh: '检查名称后点按「保存」', ko: '이름을 확인하고 «저장»을 누르세요', hi: 'नाम जाँचें और «सहेजें» दबाएँ', ga: 'Seiceáil an t-ainm agus brúigh «Sábháil»', es: 'Revisa el nombre y toca «Guardar»' },
});

const SAVED_LINKS_KEY = 'reader_saved_links', SAVED_LINKS_MAX = 300;
// The reading proxy (functions/p/[[path]].js): exercise sites listed there open through it, so a selected word or
// sentence on them is translated. The same hosts as PROXY_HOSTS there (tests/reading_proxy_test.mjs compares them).
const READING_PROXY_ORIGIN = 'https://web.ai-ebook-reader.uk';
const READING_PROXY_HOSTS = ['francaisfacile.rfi.fr', 's.francaisfacile.rfi.fr', 'fle-rfi.h5p.com', 'c.h5p.io', 'eu-west-1.cdn.h5p.com', 'www.francaisfacile.com',
    'www.bonjourdefrance.com', 'www.podcastfrancaisfacile.com', 'www.lepointdufle.net', 'ccdmd.qc.ca', 'vitrinelinguistique.oqlf.gouv.qc.ca', 'lingua.com', 'ici.radio-canada.ca',
    'breakingnewsenglish.com', 'www.newsinlevels.com', 'www.bbc.co.uk', 'learnenglish.britishcouncil.org', 'learningenglish.voanews.com', 'www.elllo.org', 'www.esl-lab.com',
    'francais.lingolia.com', 'www.lalanguefrancaise.com', 'www.laits.utexas.edu', 'www.leplaisirdapprendre.com', 'www.thefrenchexperiment.com', 'www.languageguide.org',
    'www.frenchtoday.com', 'www.learnfrenchwithalexa.com', 'www.talkinfrench.com', 'savoirs.rfi.fr', 'www.innerfrench.com', 'www.coffeebreaklanguages.com',
    'onethinginafrenchday.com', 'www.easyfrench.fm', 'www.ina.fr', 'www.litteratureaudio.com', 'www.audiocite.net', 'librivox.org', 'www.gutenberg.org', 'fr.wikipedia.org',
    'la-conjugaison.nouvelobs.com', 'www.le-dictionnaire.com', 'www.larousse.fr', 'www.bescherelle.com', 'www.cnrtl.fr',
    'learnenglishteens.britishcouncil.org', 'learnenglishkids.britishcouncil.org', 'www.ego4u.com', 'www.englishgrammar.org', 'www.grammar-monster.com', 'www.englisch-hilfen.de',
    'www.grammarly.com', 'www.ef.com', 'americanenglish.state.gov', 'www.rachelsenglish.com', 'www.speakenglishwithvanessa.com', 'www.eslpod.com', 'teacherluke.co.uk',
    'www.allearsenglish.com', 'culips.com', 'www.spotlightenglish.com', 'www.englishlikeanative.co.uk', 'www.leonardoenglish.com', 'etc.usf.edu', 'esl-bits.net',
    'www.storynory.com', 'www.manythings.org', 'simple.wikipedia.org', 'www.vocabulary.com'];
// BAnQ (Bibliothèque et Archives nationales du Québec) opens DIRECTLY, all of it: the library's resources behind its
// sign-in since 2026-12-09 (its sign-in server is behind a bot check that stops the proxy), and its public site,
// collections and documents since 2026-12-20 (owner: the site banned the proxied pages as a robot). In the browser the
// «Переклад» bookmark or the extension puts the panel there.
//
// Every other site the reader adds is checked by the server (functions/api/proxy-check.js; owner, 2026-12-20: «посилання
// додається в будь-якому разі, а застосунок перевіряє, чи пускає сайт проксі. Якщо пускає, відкриває через проксі … якщо ні,
// відкриває напряму»). The answer is kept on this device (not synced: «served» depends on this browser being the owner's):
//   ok      the site gave the proxy's own request a page, not a refusal or a bot check;
//   served  the proxy opens it for this browser: only for the owner.
// A listed site that refuses the proxy opens directly too. The check is asked when a link is added and again a day later;
// a page refused while reading is sent to the site by the proxy itself (functions/p/[[path]].js).
// The proxy and the ready list of sites are the owner's only (owner, 2026-12-22: «прибрати проксі зі списку посилань для усіх
// людей крім мене. Список сайтів залишити лише для мене»). Everyone else has the links they add themselves, opened directly,
// each with 🌐 «how to translate on this site». The server decides (/api/owner; the proxy itself refuses others,
// functions/p/[[path]].js); this mark only keeps the owner's list from flickering at start and offline. Unknown → not the owner.
const LINKS_OWNER_KEY = 'reader_links_owner';
let linksOwner = readStored(LINKS_OWNER_KEY) === '1';
function setLinksOwner(on) {
    if (on === linksOwner) return;
    linksOwner = on;
    if (on) writeStored(LINKS_OWNER_KEY, '1'); else { try { localStorage.removeItem(LINKS_OWNER_KEY); } catch (e) {} }
    refreshLinkViews();
}
async function askLinksOwner() {
    if (!linkProxyServerHere()) return;
    try {
        const res = await fetch('/api/owner', { cache: 'no-store' });
        if (res.ok) setLinksOwner((await res.json()).owner === true);
    } catch (e) {}   // offline: as last time
}
window.addEventListener('load', askLinksOwner, { once: true });
// Signed in or out in the «Від розробника» window: asked again when it closes («close» does not bubble).
document.addEventListener('close', e => { if (e.target.id === 'developer-dialog') askLinksOwner(); }, true);

const PROXY_CHECK_KEY = 'reader_proxy_check', PROXY_CHECK_AGE = 24 * 3600 * 1000, PROXY_CHECK_MAX = 300;
function proxyVerdicts() {
    try { const v = JSON.parse(readStored(PROXY_CHECK_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; }
}
// This session's answers too: on a device whose storage is full the answer was never kept, so every redraw asked again,
// every answer redrew the list, and the logos blinked between the site's icon and its letter without end (owner,
// 2026-12-20: «кілька іконок блимають … безкінечно»).
const proxyVerdictsThisSession = {};
const proxyVerdictFor = host => { if (!linksOwner) return null; const v = proxyVerdictsThisSession[host] || proxyVerdicts()[host]; return v && typeof v === 'object' ? v : null; };
// 'listed' (the proxy's own list), 'own' (any other site that lets the proxy in) or '' (directly: always for anyone but the owner).
function readingProxyRoute(url) {
    if (!linksOwner) return '';
    let u; try { u = new URL(url); } catch (e) { return ''; }
    if (u.protocol !== 'https:' || u.port) return '';
    const v = proxyVerdictFor(u.hostname);
    if (READING_PROXY_HOSTS.includes(u.host)) return v && v.ok === false ? '' : 'listed';
    return v && v.ok === true && v.served === true && !/(^|\.)banq\.qc\.ca$/.test(u.hostname) ? 'own' : '';
}
function readingProxyUrl(url) {
    if (!readingProxyRoute(url)) return '';
    const u = new URL(url);
    return `${READING_PROXY_ORIGIN}/p/${u.host}${u.pathname}${u.search}${u.hash}`;
}
const onAppHost = (origin = location.origin) => {
    let host = ''; try { host = new URL(origin).hostname; } catch (e) {}
    return VOICE_PASS_HOSTS.includes(host) || host.endsWith('.ai-ebook-reader.pages.dev');
};
const proxyChecksRunning = new Set(), proxyChecksAsked = new Set();   // asked in this session: once per site unless forced
// Whether this page has the server that answers the check (overridden by the tests, which run on 127.0.0.1).
let linkProxyServerHere = () => onAppHost();
// The answers that change a card redraw the links once, together, not once per answer.
let linkViewsRefreshTimer = 0;
function refreshLinkViewsSoon() {
    clearTimeout(linkViewsRefreshTimer);
    linkViewsRefreshTimer = setTimeout(refreshLinkViews, 300);
}
// Ask the server about a link's site (on the app's own hosts only: a local copy has no server). Redraws the links when the answer changes.
async function checkLinkProxy(url, force = false) {
    let u; try { u = new URL(url); } catch (e) { return null; }
    const host = u.hostname;
    if (!linksOwner || !linkProxyServerHere() || u.protocol !== 'https:' || u.port || /(^|\.)banq\.qc\.ca$/.test(host) || proxyChecksRunning.has(host)) return null;
    const old = proxyVerdictFor(host);
    if (!force && old && Date.now() - (Number(old.at) || 0) < PROXY_CHECK_AGE) return old;
    if (!force && proxyChecksAsked.has(host)) return old;
    const routeBefore = readingProxyRoute(u.href);
    proxyChecksRunning.add(host); proxyChecksAsked.add(host);
    try {
        const res = await fetch('/api/proxy-check?url=' + encodeURIComponent(u.href), { cache: 'no-store' });
        if (!res.ok) return null;
        const j = await res.json();
        const v = { ok: j.ok === true, served: j.served === true, reason: String(j.reason || '').slice(0, 20), at: Date.now() };
        proxyVerdictsThisSession[host] = v;
        const all = proxyVerdicts(); delete all[host]; all[host] = v;
        const keys = Object.keys(all);
        for (const k of keys.slice(0, Math.max(0, keys.length - PROXY_CHECK_MAX))) delete all[k];
        try { writeStored(PROXY_CHECK_KEY, JSON.stringify(all)); } catch (e) {}
        if (readingProxyRoute(u.href) !== routeBefore) refreshLinkViewsSoon();   // only when the card itself changes
        return v;
    } catch (e) { return null; } finally { proxyChecksRunning.delete(host); }
}

// The address a link in the app opens (owner, 2026-12-20: Microsoft's voice on RFI pages): on the app's own hosts it goes
// through /api/voice-pass (functions/api/voice-pass.js), which gives the owner's device the voice cookie on the proxy's
// host and sends everyone else straight on. Elsewhere (a local copy without the server) the proxy's address itself.
// An owner's own site («own», above) goes the same way: the same pass gives the owner's browser the sites cookie there.
const VOICE_PASS_HOSTS = ['ai-ebook-reader.uk', 'ai-ebook-reader.pages.dev'];
function readingProxyOpenUrl(url, origin = location.origin) {
    const proxied = readingProxyUrl(url);
    if (!proxied) return '';
    if (!onAppHost(origin)) return proxied;
    return `${origin}/api/voice-pass?to=${encodeURIComponent(proxied.slice(READING_PROXY_ORIGIN.length))}`;
}
// A tap on a proxied link (owner, 2026-12-20: «нажимаю хрестик зверху зліва … і воно мене викидає взагалі з застосунку»). The
// link's own href is the proxy's address, outside the installed app, so Android opens it in a tab over the app and its ✕
// comes back to the app. /api/voice-pass is the app's own address: opened from the installed app it replaced the app in its
// own window, and ✕ closed everything. So the pass is fetched here (json=1) and the tab opens straight on the proxy's host;
// within the tap's user activation (≤ 2.5 s), else the plain proxy address. Elsewhere (a local copy) the link opens as it is.
function openReadingProxyLink(e, url) {
    const pass = readingProxyOpenUrl(url), direct = readingProxyUrl(url);
    if (!pass || !direct || pass === direct || e.defaultPrevented) return;
    e.preventDefault();
    openProxyTab(pass, direct);
}
function openProxyTab(pass, direct) {
    const open = to => { const w = window.open(to, '_blank'); if (w) { try { w.opener = null; } catch (err) {} } };
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 2500);
    fetch(pass + '&json=1', { cache: 'no-store', signal: ctl.signal })
        .then(r => (r.ok ? r.json() : null))
        .then(j => open(j && typeof j.to === 'string' && j.to.startsWith(READING_PROXY_ORIGIN + '/') ? j.to : direct))
        .catch(() => open(direct))
        .finally(() => clearTimeout(timer));
}

// «Поділитися → AI Reader» from a site opened directly (owner, 2026-12-21: «знаходячись на сайті … переключатися … коли я
// нажму переклад, то він перезапуститься вже через проксі»). No page can put a button on another site, so the browser's own
// «Поділитися» brings its address here (js/pwa-lifecycle.js), and one tap opens the same page through the proxy. The tap is
// needed: a tab may only be opened by one. The page's «↗» (proxy-assets/translate.js) goes the other way.
function sharedPageUrl(text) {
    const m = /https:\/\/[^\s<>"'«»]+/.exec(String(text || ''));
    if (!m) return '';
    if (String(text).replace(m[0], '').trim().length > 160) return '';   // a quote that holds a link is text to translate
    let u; try { u = new URL(m[0].replace(/[.,;:!?)\]]+$/, '')); } catch (e) { return ''; }
    if (u.port || /(^|\.)(ai-ebook-reader\.uk|ai-ebook-reader\.pages\.dev)$/.test(u.hostname)) return '';
    return u.href;
}
function offerSharedPageTranslated(url) {
    if (!linksOwner) return false;
    let u; try { u = new URL(url); } catch (e) { return false; }
    const proxied = `${READING_PROXY_ORIGIN}/p/${u.host}${u.pathname}${u.search}${u.hash}`;
    const pass = onAppHost() ? `${location.origin}/api/voice-pass?to=${encodeURIComponent(proxied.slice(READING_PROXY_ORIGIN.length))}` : proxied;
    let d = document.getElementById('shared-page-dialog');
    if (!d) {
        d = document.createElement('dialog'); d.id = 'shared-page-dialog'; d.setAttribute('aria-labelledby', 'sp-title');
        d.innerHTML = '<h3 id="sp-title" class="sp-title"></h3><p class="sp-host"></p><div class="sp-row"><button type="button" class="sp-go"></button><button type="button" class="sp-no"></button></div>';
        document.body.appendChild(d);
        d.querySelector('.sp-no').addEventListener('click', () => d.close());
    }
    d.querySelector('.sp-title').textContent = t('sharedPageAsk');
    d.querySelector('.sp-host').textContent = u.hostname.replace(/^www\./, '');
    d.querySelector('.sp-go').textContent = '🌐 ' + t('sharedPageGo');
    d.querySelector('.sp-no').textContent = t('cancel');
    d.querySelector('.sp-go').onclick = () => { d.close(); if (pass === proxied) { const w = window.open(proxied, '_blank'); if (w) { try { w.opener = null; } catch (e) {} } } else openProxyTab(pass, proxied); };
    try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
    return true;
}
Object.assign(I18N, {
    sharedPageAsk: { uk: 'Відкрити цю сторінку з перекладом?', en: 'Open this page with translation?', fr: 'Ouvrir cette page avec la traduction ?', ru: 'Открыть эту страницу с переводом?',
        zh: '以翻译模式打开此页面？', ko: '이 페이지를 번역과 함께 열까요?', hi: 'यह पृष्ठ अनुवाद के साथ खोलें?', ga: 'An leathanach seo a oscailt le haistriúchán?', es: '¿Abrir esta página con traducción?' },
    sharedPageGo: { uk: 'З перекладом', en: 'With translation', fr: 'Avec traduction', ru: 'С переводом', zh: '带翻译', ko: '번역과 함께', hi: 'अनुवाद के साथ', ga: 'Le haistriúchán', es: 'Con traducción' }
});

// The owner's ready list, after their own links (every reader had it until 2026-12-22): part of the app, not of the saved list. BAnQ and BAnQ
// numérique (owner, 2026-12-20: «по замовчуванню … щоб вони було видно для всіх») open directly. No collections.banq.qc.ca:
// its home page answers 401 (it only serves the documents BAnQ numérique opens), owner 2026-12-20: «Прибери collections».
// The learning sites (owner, 2026-12-20: «можеш додати їх усі, навіть ті, які не пропустили») open through the proxy, with
// translation, like any listed site; TV5MONDE and the Portail linguistique du Canada refused the proxy that day, so they open directly.
// Grouped by what they are for, each with who makes it (owner, 2026-12-20: «погрупувати за змістом … коротенький опис … якщо
// це сайт популярного університету, це буде тільки підтверджувати його якість»): `org` is a proper name (never translated),
// `kind` one of LINK_KINDS. The sites added that day were checked with /api/proxy-check and carry no ad network on their
// home page (sites with ads stay off this list: the owner opens them as their own links, where the proxy drops the ads);
// the podcasts and audio (owner: «супер чітка вимова … субтитри … скачати … PDF») are in the -audio groups.
// `direct: true` (owner, 2026-12-21: «Радіо подкаст франц» — a black screen): a site whose player does not work through the
// proxy opens from the site itself by default; its card keeps «🌐 З перекладом» for reading its text through the proxy.
// Radio-Canada OHdio: through the proxy its live radio buttons stayed disabled and its covers did not load (checked as a
// visitor that day). BBC 6 Minute English: its audio did not play through the proxy (owner, 2026-12-20).
const LINK_GROUPS = ['fr-learn', 'fr-audio', 'fr-read', 'fr-dict', 'en-learn', 'en-audio', 'en-read', 'en-dict', 'library'];
const LINK_KINDS = ['univ', 'broadcaster', 'gov', 'publisher', 'library', 'teacher', 'school', 'project', 'wiki', 'research', 'culture'];
const DEFAULT_LINKS = [
    // French: lessons and exercises
    { url: 'https://www.bonjourdefrance.com/', title: 'Bonjour de France', group: 'fr-learn', org: 'Bonjour de France', kind: 'project' },
    { url: 'https://www.lepointdufle.net/', title: 'Le Point du FLE', group: 'fr-learn', org: 'Le Point du FLE', kind: 'project' },
    { url: 'https://ccdmd.qc.ca/ressources/?_langues=fr&_disciplines=602-francais-langue-seconde', title: 'CCDMD — français langue seconde', group: 'fr-learn', org: 'CCDMD (Québec)', kind: 'gov' },
    { url: 'https://www.laits.utexas.edu/tex/', title: "Tex's French Grammar", group: 'fr-learn', org: 'University of Texas at Austin', kind: 'univ' },
    { url: 'https://www.laits.utexas.edu/fi/', title: 'Français interactif', group: 'fr-learn', org: 'University of Texas at Austin', kind: 'univ' },
    { url: 'https://www.leplaisirdapprendre.com/', title: "Le plaisir d'apprendre", group: 'fr-learn', org: 'CAVILAM – Alliance Française', kind: 'school' },
    { url: 'https://francais.lingolia.com/fr/', title: 'Lingolia — grammaire française', group: 'fr-learn', org: 'Lingolia', kind: 'project' },
    { url: 'https://www.lalanguefrancaise.com/', title: 'La langue française', group: 'fr-learn', org: 'La langue française', kind: 'project' },
    { url: 'https://www.thefrenchexperiment.com/', title: 'The French Experiment', group: 'fr-learn', org: 'The French Experiment', kind: 'project' },
    { url: 'https://www.languageguide.org/french/', title: 'Language Guide — French', group: 'fr-learn', org: 'LanguageGuide.org', kind: 'project' },
    { url: 'https://www.frenchtoday.com/blog/', title: 'French Today', group: 'fr-learn', org: 'Camille Chevalier-Karfis', kind: 'teacher' },
    { url: 'https://www.learnfrenchwithalexa.com/', title: 'Learn French with Alexa', group: 'fr-learn', org: 'Alexa Polidoro', kind: 'teacher' },
    { url: 'https://www.talkinfrench.com/', title: 'Talk in French', group: 'fr-learn', org: 'Talk in French', kind: 'school' },
    { url: 'https://apprendre.tv5monde.com/fr', title: 'TV5MONDE — Apprendre le français', group: 'fr-learn', org: 'TV5MONDE', kind: 'broadcaster' },
    { url: 'https://nos-langues.canada.ca/fr/index', title: 'Portail linguistique du Canada', group: 'fr-learn', org: 'Gouvernement du Canada', kind: 'gov' },
    // French: podcasts and audio
    { url: 'https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fran%C3%A7ais-facile/', title: 'Journal en français facile', group: 'fr-audio', org: 'RFI', kind: 'broadcaster' },
    { url: 'https://www.podcastfrancaisfacile.com/', title: 'Podcast français facile', group: 'fr-audio', org: 'Podcast français facile', kind: 'project' },
    { url: 'https://savoirs.rfi.fr/', title: 'RFI Savoirs', group: 'fr-audio', org: 'RFI', kind: 'broadcaster' },
    { url: 'https://ici.radio-canada.ca/ohdio', title: 'Radio-Canada OHdio', group: 'fr-audio', org: 'Radio-Canada', kind: 'broadcaster', direct: true },
    { url: 'https://www.innerfrench.com/', title: 'innerFrench', group: 'fr-audio', org: 'Hugo Cotton', kind: 'teacher' },
    { url: 'https://onethinginafrenchday.com/', title: 'One Thing in a French Day', group: 'fr-audio', org: 'Laetitia Perraut', kind: 'teacher' },
    { url: 'https://www.coffeebreaklanguages.com/coffeebreakfrench/', title: 'Coffee Break French', group: 'fr-audio', org: 'Radio Lingua', kind: 'school' },
    { url: 'https://www.easyfrench.fm/', title: 'Easy French Podcast', group: 'fr-audio', org: 'Easy Languages', kind: 'project' },
    { url: 'https://www.ina.fr/', title: 'INA — archives radio et télé', group: 'fr-audio', org: 'Institut national de l\'audiovisuel', kind: 'gov' },
    { url: 'https://www.litteratureaudio.com/', title: 'Littérature audio', group: 'fr-audio', org: 'Littérature audio', kind: 'project' },
    { url: 'https://www.audiocite.net/', title: 'Audiocité — livres audio', group: 'fr-audio', org: 'Audiocité', kind: 'project' },
    { url: 'https://librivox.org/search?primary_key=2&search_category=language&search_page=1&search_form=get_results', title: 'LibriVox — livres audio en français', group: 'fr-audio', org: 'LibriVox', kind: 'project' },
    // French: reading and books
    { url: 'https://lingua.com/french/reading/', title: 'Lingua.com — lectures en français', group: 'fr-read', org: 'Lingua.com', kind: 'project' },
    { url: 'https://www.gutenberg.org/browse/languages/fr', title: 'Project Gutenberg — livres en français', group: 'fr-read', org: 'Project Gutenberg', kind: 'library' },
    { url: 'https://fr.wikipedia.org/', title: 'Wikipédia', group: 'fr-read', org: 'Wikimedia', kind: 'wiki' },
    // French: dictionaries and conjugation
    { url: 'https://vitrinelinguistique.oqlf.gouv.qc.ca/', title: 'Vitrine linguistique (OQLF)', group: 'fr-dict', org: 'Office québécois de la langue française', kind: 'gov' },
    { url: 'https://www.larousse.fr/dictionnaires/francais', title: 'Larousse — dictionnaire', group: 'fr-dict', org: 'Larousse', kind: 'publisher' },
    { url: 'https://www.cnrtl.fr/', title: 'CNRTL — dictionnaires', group: 'fr-dict', org: 'CNRS', kind: 'research' },
    { url: 'https://www.bescherelle.com/', title: 'Bescherelle', group: 'fr-dict', org: 'Hatier', kind: 'publisher' },
    { url: 'https://la-conjugaison.nouvelobs.com/', title: 'La conjugaison', group: 'fr-dict', org: 'Le Nouvel Obs', kind: 'publisher' },
    { url: 'https://www.le-dictionnaire.com/', title: 'Le Dictionnaire', group: 'fr-dict', org: 'Le-dictionnaire.com', kind: 'project' },
    // English: lessons and exercises
    { url: 'https://learnenglish.britishcouncil.org/', title: 'British Council LearnEnglish', group: 'en-learn', org: 'British Council', kind: 'culture' },
    { url: 'https://learnenglishteens.britishcouncil.org/', title: 'LearnEnglish Teens', group: 'en-learn', org: 'British Council', kind: 'culture' },
    { url: 'https://learnenglishkids.britishcouncil.org/', title: 'LearnEnglish Kids', group: 'en-learn', org: 'British Council', kind: 'culture' },
    { url: 'https://americanenglish.state.gov/', title: 'American English', group: 'en-learn', org: 'U.S. Department of State', kind: 'gov' },
    { url: 'https://www.ego4u.com/', title: 'ego4u — English grammar', group: 'en-learn', org: 'ego4u', kind: 'project' },
    { url: 'https://www.englishgrammar.org/', title: 'EnglishGrammar.org', group: 'en-learn', org: 'EnglishGrammar.org', kind: 'project' },
    { url: 'https://www.grammar-monster.com/', title: 'Grammar Monster', group: 'en-learn', org: 'Grammar Monster', kind: 'project' },
    { url: 'https://www.englisch-hilfen.de/en/', title: 'English Exercises (englisch-hilfen.de)', group: 'en-learn', org: 'englisch-hilfen.de', kind: 'project' },
    { url: 'https://www.ef.com/wwen/english-resources/', title: 'EF English resources', group: 'en-learn', org: 'EF Education First', kind: 'school' },
    { url: 'https://www.grammarly.com/blog/', title: 'Grammarly blog', group: 'en-learn', org: 'Grammarly', kind: 'project' },
    { url: 'https://www.rachelsenglish.com/', title: "Rachel's English — pronunciation", group: 'en-learn', org: 'Rachel Smith', kind: 'teacher' },
    { url: 'https://www.speakenglishwithvanessa.com/', title: 'Speak English with Vanessa', group: 'en-learn', org: 'Vanessa Rasmussen', kind: 'teacher' },
    // English: podcasts and audio
    { url: 'https://www.bbc.co.uk/learningenglish/', title: 'BBC Learning English', group: 'en-audio', org: 'BBC', kind: 'broadcaster' },
    { url: 'https://www.bbc.co.uk/learningenglish/english/features/6-minute-english', title: 'BBC 6 Minute English', group: 'en-audio', org: 'BBC', kind: 'broadcaster', direct: true },
    { url: 'https://learningenglish.voanews.com/', title: 'VOA Learning English', group: 'en-audio', org: 'Voice of America', kind: 'broadcaster' },
    { url: 'https://www.elllo.org/', title: 'ELLLO', group: 'en-audio', org: 'Todd Beuckens', kind: 'teacher' },
    { url: 'https://www.esl-lab.com/', title: 'ESL Lab', group: 'en-audio', org: 'Randall Davis', kind: 'teacher' },
    { url: 'https://www.eslpod.com/', title: 'ESL Pod', group: 'en-audio', org: 'ESL Pod', kind: 'school' },
    { url: 'https://teacherluke.co.uk/', title: "Luke's English Podcast", group: 'en-audio', org: 'Luke Thompson', kind: 'teacher' },
    { url: 'https://www.allearsenglish.com/', title: 'All Ears English', group: 'en-audio', org: 'All Ears English', kind: 'school' },
    { url: 'https://culips.com/', title: 'Culips', group: 'en-audio', org: 'Culips', kind: 'school' },
    { url: 'https://www.spotlightenglish.com/', title: 'Spotlight English', group: 'en-audio', org: 'Spotlight', kind: 'project' },
    { url: 'https://www.englishlikeanative.co.uk/', title: 'English Like a Native', group: 'en-audio', org: 'Anna Tyrie', kind: 'teacher' },
    { url: 'https://www.leonardoenglish.com/', title: 'English Learning for Curious Minds', group: 'en-audio', org: 'Leonardo English', kind: 'school' },
    { url: 'https://etc.usf.edu/lit2go/', title: 'Lit2Go — audiobooks with text', group: 'en-audio', org: 'University of South Florida', kind: 'univ' },
    { url: 'https://librivox.org/', title: 'LibriVox — free audiobooks', group: 'en-audio', org: 'LibriVox', kind: 'project' },
    { url: 'https://esl-bits.net/', title: 'ESL Bits — stories to listen and read', group: 'en-audio', org: 'ESL Bits', kind: 'project' },
    { url: 'https://www.storynory.com/', title: 'Storynory — audio stories', group: 'en-audio', org: 'Storynory', kind: 'project' },
    // English: reading and books
    { url: 'https://breakingnewsenglish.com/', title: 'Breaking News English', group: 'en-read', org: 'Sean Banville', kind: 'teacher' },
    { url: 'https://www.newsinlevels.com/', title: 'News in Levels', group: 'en-read', org: 'News in Levels', kind: 'project' },
    { url: 'https://www.manythings.org/', title: 'ManyThings — reading and quizzes', group: 'en-read', org: 'Charles Kelly', kind: 'teacher' },
    { url: 'https://www.gutenberg.org/browse/languages/en', title: 'Project Gutenberg — English books', group: 'en-read', org: 'Project Gutenberg', kind: 'library' },
    { url: 'https://simple.wikipedia.org/', title: 'Simple English Wikipedia', group: 'en-read', org: 'Wikimedia', kind: 'wiki' },
    // English: dictionaries
    { url: 'https://www.vocabulary.com/', title: 'Vocabulary.com', group: 'en-dict', org: 'Vocabulary.com', kind: 'project' },
    // Libraries
    { url: 'https://www.banq.qc.ca/', title: 'BAnQ', group: 'library', org: 'Bibliothèque et Archives nationales du Québec', kind: 'library' },
    { url: 'https://numerique.banq.qc.ca/', title: 'BAnQ numérique', group: 'library', org: 'Bibliothèque et Archives nationales du Québec', kind: 'library' },
];
// The defaults the reader has not saved themselves (a saved one shows once, as theirs).
// A default the reader removed with 🗑 (owner, 2026-12-20: «видалити ті посилання, які не є навчальними … які несуть
// цінності») is hidden by a «hide» mark (synced with the other marks); «Повернути прибрані сайти» clears those marks.
const defaultLinksShown = (own = listSavedLinks()) => !linksOwner ? [] : DEFAULT_LINKS.filter(d => !own.some(l => l.url === d.url) && !linkMark(d.url).hide);
const hiddenDefaultLinks = () => !linksOwner ? [] : DEFAULT_LINKS.filter(d => linkMark(d.url).hide);
const defaultLinkFor = url => DEFAULT_LINKS.find(d => d.url === url) || null;

// ❤ and «visited» (owner, 2026-12-20: «сердечко … виділяти ті, які сподобались найбільше … ті, які були вже відвідувані,
// підсвічувати трошки іншим кольором … я можу його відвідувати, але не поставити сердечко»): two separate marks per
// address, for the reader's own links and the defaults alike, { url: { fav: 1, seen: time } }. Synced like the list.
const LINK_MARKS_KEY = 'reader_link_marks', LINK_MARKS_MAX = 600;
function linkMarks() {
    try { const v = JSON.parse(readStored(LINK_MARKS_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; }
}
const linkMark = url => { const m = linkMarks()[url]; return m && typeof m === 'object' ? m : {}; };
function setLinkMark(url, change) {
    const all = linkMarks(), m = Object.assign({}, all[url], change);
    for (const k of Object.keys(m)) if (!m[k]) delete m[k];
    delete all[url];
    if (Object.keys(m).length) all[url] = m;
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - LINK_MARKS_MAX))) if (!all[k].fav && !all[k].hide) delete all[k];   // the oldest visits go first, never a ❤ or a removed site
    try { writeStored(LINK_MARKS_KEY, JSON.stringify(all)); } catch (e) { return false; }
    return true;
}
const isLinkFav = url => !!linkMark(url).fav;
const isLinkSeen = url => !!linkMark(url).seen;
// «Університет Техасу · університет»: who makes a default site and what kind of place it is.
function linkAbout(link) {
    const d = linksOwner && defaultLinkFor(link.url);
    if (!d || !d.org) return '';
    return LINK_KINDS.includes(d.kind) ? `${d.org} · ${t('linksKind' + d.kind[0].toUpperCase() + d.kind.slice(1))}` : d.org;
}
const linkGroupLabel = g => t('linksGroup' + g.split('-').map(p => p[0].toUpperCase() + p.slice(1)).join(''));

function savedLinkUrl(value) {
    const v = String(value || '').trim();
    if (!/^https?:\/\/\S+$/i.test(v)) return '';
    try { const u = new URL(v); return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; }
}
function listSavedLinks() {
    try {
        const list = JSON.parse(readStored(SAVED_LINKS_KEY) || '[]');
        // Synced from another device or edited by hand: only well-formed http(s) entries are ever shown or opened.
        return Array.isArray(list) ? list.filter(l => l && savedLinkUrl(l.url) === l.url) : [];
    } catch (e) { return []; }
}
function refreshLinkViews() {
    if (typeof renderRecentBooks === 'function' && shelfView === 'link') renderRecentBooks();
    if (typeof libraryState !== 'undefined' && libraryState.source === 'shelf' && shelfView === 'link' && typeof runShelfList === 'function') runShelfList();
}
// The site checks are rebuilt by asking again: the first thing given up when localStorage is full (js/core.js).
onStorageFull(() => { try { if (localStorage.getItem(PROXY_CHECK_KEY) === null) return false; localStorage.removeItem(PROXY_CHECK_KEY); return true; } catch (e) { return false; } });
function writeSavedLinks(list) {
    // writeStored answers false instead of throwing: a link that was not kept must not be reported as saved (owner, 2026-12-20).
    if (!writeStored(SAVED_LINKS_KEY, JSON.stringify(list.slice(0, SAVED_LINKS_MAX)))) { showToast(t('storageWarn')); return false; }
    refreshLinkViews();
    return true;
}
const isLinkSaved = url => listSavedLinks().some(l => l.url === url);
// { url, title, bookKey?, bookName?, page? } — the same address again moves to the top with the newest details.
function saveLink(entry) {
    const url = savedLinkUrl(entry.url);
    if (!url) return false;
    const rest = listSavedLinks().filter(l => l.url !== url);
    const host = new URL(url).host;
    const link = { url, title: String(entry.title || '').trim().slice(0, 200) || savedLinkAutoTitle(url) || host, at: Date.now() };
    if (entry.bookKey) Object.assign(link, { bookKey: entry.bookKey, bookName: String(entry.bookName || '').slice(0, 200), page: Number(entry.page) || 0 });
    if (!writeSavedLinks([link, ...rest])) return false;
    checkLinkProxy(url, true);   // added: does its site let the proxy in? (the card changes when the answer comes)
    return true;
}
function removeSavedLink(url) { return writeSavedLinks(listSavedLinks().filter(l => l.url !== url)); }

// The book this link was found in, opened on that page (a saved book from «Мої книги»).
async function openSavedLinkPage(link) {
    if (typeof closeLibrary === 'function' && typeof libraryState !== 'undefined' && libraryState.source) closeLibrary();
    if (state.bookKey !== link.bookKey && !(await openShelfBook(link.bookKey))) return;
    if (state.bookKey === link.bookKey && state.format === 'pdf' && link.page) goToPhysicalPage(link.page, { instant: true });
}

// A readable name from the address alone (the page itself cannot be read from here: other sites send no CORS, some block
// servers): the site — its subdomain and main name, short names in capitals (RFI, BBC) — and the last meaningful part
// of the path. https://francaisfacile.rfi.fr/fr/exercices/passe-compose → «Francaisfacile RFI — Passe compose».
const LINK_TWO_PART_SUFFIXES = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.ua', 'org.ua', 'in.ua', 'gov.ua', 'kiev.ua', 'com.au',
    'co.jp', 'com.br', 'gouv.fr', 'co.kr', 'co.nz', 'com.mx', 'com.ar', 'co.in', 'com.cn', 'com.tr', 'com.pl']);
const LINK_SKIP_PARTS = new Set(['www', 'm', 'index', 'home', 'html', 'htm', 'php', 'aspx', 'pdf', 'article', 'articles', 'page', 'pages', 'post', 'posts', 'amp']);
function savedLinkAutoTitle(value) {
    const url = savedLinkUrl(value);
    if (!url) return '';
    const u = new URL(url);
    const labels = u.hostname.replace(/^www\./, '').split('.');
    const cut = labels.length > 2 && LINK_TWO_PART_SUFFIXES.has(labels.slice(-2).join('.')) ? 2 : 1;
    const names = labels.slice(0, -cut).filter(l => !LINK_SKIP_PARTS.has(l));
    const word = w => w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1);
    const site = names.length > 1 ? [...names.slice(0, -1), names.at(-1)].map(word).join(' ') : names.map(word).join(' ') || u.hostname;
    let part = '';
    for (const seg of u.pathname.split('/').reverse()) {
        let s = ''; try { s = decodeURIComponent(seg); } catch (e) { s = seg; }
        s = s.replace(/\.[a-z0-9]{2,5}$/i, '');
        if (s.length <= 2 || /^\d+$/.test(s) || /^[0-9a-f-]{16,}$/i.test(s) || LINK_SKIP_PARTS.has(s.toLowerCase())) continue;
        part = s.replace(/[-_+]+/g, ' ').trim();
        break;
    }
    return (part ? `${site} — ${part[0].toUpperCase()}${part.slice(1)}` : site).slice(0, 120);
}

// The site's logo: its favicon from Google's favicon service (it knows sites that refuse servers, like RFI), shown over a
// coloured tile with the site's first letter. No logo, offline, or only the tiny default globe (< 32 px) → the tile stays.
const LINK_LOGO_URL = host => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
// Sites whose logo has loaded on this page: a redrawn card shows it at once (the browser has it), not the letter first.
const linkLogosShown = new Set();
function savedLinkLogo(url, title) {
    const box = document.createElement('span'); box.className = 'link-logo'; box.setAttribute('aria-hidden', 'true');
    let host = ''; try { host = new URL(url).hostname; } catch (e) {}
    let h = 0; for (const ch of host) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    box.style.setProperty('--logo-hue', h % 360);
    const letter = document.createElement('b'); letter.textContent = (String(title || host).trim()[0] || '•').toUpperCase();
    box.append(letter);
    if (host) {
        const img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
        const noLogo = () => { linkLogosShown.delete(host); box.classList.remove('has-img'); img.remove(); };
        img.addEventListener('load', () => { if (img.naturalWidth >= 32) { linkLogosShown.add(host); box.classList.add('has-img'); } else noLogo(); });
        img.addEventListener('error', noLogo);
        if (linkLogosShown.has(host)) box.classList.add('has-img');
        img.src = box.dataset.logo = LINK_LOGO_URL(host);
        box.append(img);
    }
    return box;
}

// One «+ Додати» button; it opens the form in place: the address (with «Вставити» from the clipboard), the name filled in
// from the address until the reader types their own, and a live preview of the card.
function savedLinkAdder() {
    const box = document.createElement('div'); box.className = 'links-adder';
    const open = document.createElement('button'); open.type = 'button'; open.className = 'btn-primary links-add-btn'; open.textContent = t('linksAdd');
    const form = document.createElement('form'); form.className = 'links-form'; form.hidden = true; form.noValidate = true;
    const head = document.createElement('h4'); head.textContent = t('linksNewTitle');
    const urlLabel = document.createElement('label'); urlLabel.textContent = t('linksUrlLabel');
    const urlRow = document.createElement('div'); urlRow.className = 'links-row';
    const url = document.createElement('input'); url.type = 'url'; url.inputMode = 'url'; url.className = 'links-url'; url.autocomplete = 'off';
    url.placeholder = 'https://…'; url.setAttribute('aria-label', t('linksUrlLabel'));
    const paste = document.createElement('button'); paste.type = 'button'; paste.className = 'links-paste'; paste.textContent = '📋 ' + t('linksPaste');
    urlRow.append(url, paste); urlLabel.append(urlRow);
    const nameLabel = document.createElement('label'); nameLabel.textContent = t('linksNameLabel');
    const name = document.createElement('input'); name.type = 'text'; name.className = 'links-name'; name.maxLength = 200;
    name.setAttribute('aria-label', t('linksNameLabel'));
    nameLabel.append(name);
    const preview = document.createElement('div'); preview.className = 'links-preview';
    const buttons = document.createElement('div'); buttons.className = 'links-buttons';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'links-cancel'; cancel.textContent = t('linksCancel');
    const save = document.createElement('button'); save.type = 'submit'; save.className = 'btn-primary links-save'; save.textContent = t('linksSave');
    buttons.append(cancel, save);
    form.append(head, urlLabel, nameLabel, preview, buttons);
    box.append(open, form);

    let named = false;   // the reader typed a name: the address no longer overwrites it
    const refresh = () => {
        const link = savedLinkUrl(url.value);
        if (!named) name.value = link ? savedLinkAutoTitle(link) : '';
        preview.replaceChildren(...(link ? [savedLinkCard({ url: link, title: name.value.trim() || savedLinkAutoTitle(link) }, true)] : []));
        save.disabled = !link;
    };
    url.addEventListener('input', refresh);
    name.addEventListener('input', () => { named = name.value.trim() !== ''; refresh(); });
    paste.hidden = !navigator.clipboard?.readText;
    paste.addEventListener('click', async () => {
        try { const text = (await navigator.clipboard.readText()).trim(); if (text) { url.value = text; refresh(); } } catch (e) { url.focus(); }
    });
    open.addEventListener('click', () => { open.hidden = true; form.hidden = false; named = false; url.value = ''; refresh(); url.focus(); });
    // «➕ До моїх посилань» on a page read through the proxy (pendingLinkAdd, below): the form comes filled in; the reader saves it.
    if (pendingLinkAdd) {
        const add = pendingLinkAdd; pendingLinkAdd = null;
        open.hidden = true; form.hidden = false; url.value = add.url; named = !!add.title; name.value = add.title; refresh();
        requestAnimationFrame(() => { save.focus({ preventScroll: true }); form.scrollIntoView({ block: 'nearest' }); });
        showToast(t('linksFromSite'));
    }
    cancel.addEventListener('click', () => { form.hidden = true; open.hidden = false; });
    form.addEventListener('submit', e => {
        e.preventDefault();
        if (!savedLinkUrl(url.value)) { showToast(t('linksBadUrl')); url.focus(); return; }
        if (saveLink({ url: url.value, title: name.value })) showToast(t('linksSaved'));   // the list redraws: the form closes
    });
    return box;
}

// «🌐 Як перекласти на цьому сайті» (owner, 2026-12-20: on a site that opens directly, an easy way to the translation panel,
// «не забувай про всі мови в меню»): the «Переклад» bookmark (proxy-assets/bookmarklet.js, the same line as
// extensions/mauril/README.md), to copy and save once, and how to call it on the site. No page can put the panel on another
// site by itself, so the bookmark is the way. Every text is in the menu language, the bookmark's name too.
const TRANSLATE_BOOKMARK = "javascript:(function(){var s=document.createElement('script');s.src='https://ai-ebook-reader.pages.dev/proxy-assets/bookmarklet.js?t='+Date.now();s.onerror=function(){alert('Переклад: цей сайт не дозволяє панель перекладу.')};document.documentElement.appendChild(s)})()";
function translateHowDialog(link) {
    let d = document.getElementById('translate-how-dialog');
    if (!d) {
        d = document.createElement('dialog'); d.id = 'translate-how-dialog'; d.setAttribute('aria-labelledby', 'th-title');
        d.innerHTML = '<div class="th-head"><h3 id="th-title" class="th-title"></h3><button type="button" class="close-panel-btn th-close"><svg class="mi" aria-hidden="true"><use href="#i-close"/></svg></button></div>'
            + '<div class="th-body"><p class="th-intro"></p><h4 class="th-once"></h4><ol class="th-once-steps"></ol><textarea class="th-code" readonly rows="3"></textarea>'
            + '<button type="button" class="btn-primary th-copy"></button><h4 class="th-each"></h4><ol class="th-each-steps"></ol><a class="btn-primary th-open" target="_blank" rel="noopener noreferrer"></a></div>';
        document.body.appendChild(d);
        d.querySelector('.th-close').addEventListener('click', () => d.close());
        d.addEventListener('click', e => { if (e.target === d) d.close(); });
        const code = d.querySelector('.th-code');
        code.addEventListener('focus', () => code.select());
        d.querySelector('.th-copy').addEventListener('click', async () => {
            try { await navigator.clipboard.writeText(TRANSLATE_BOOKMARK); showToast(t('linksHowCopied')); }
            catch (e) { code.focus(); code.select(); try { if (document.execCommand('copy')) showToast(t('linksHowCopied')); } catch (err) {} }
        });
    }
    const name = `«${t('linksBmName')}»`;
    const steps = (ol, key) => ol.replaceChildren(...t(key).split('\n').map(line => { const li = document.createElement('li'); li.textContent = line.replaceAll('{name}', name); return li; }));
    d.dir = state.uiLang === 'ar' ? 'rtl' : 'ltr';
    d.querySelector('.th-title').textContent = t('linksHowTo');
    d.querySelector('.th-close').setAttribute('aria-label', t('tClose'));
    d.querySelector('.th-intro').textContent = t('linksHowIntro');
    d.querySelector('.th-once').textContent = t('linksHowOnce');
    steps(d.querySelector('.th-once-steps'), 'linksHowOnceSteps');
    d.querySelector('.th-code').value = TRANSLATE_BOOKMARK;
    d.querySelector('.th-copy').textContent = t('linksHowCopy');
    d.querySelector('.th-each').textContent = t('linksHowEach');
    steps(d.querySelector('.th-each-steps'), 'linksHowEachSteps');
    const open = d.querySelector('.th-open');
    open.textContent = `${t('linksOpen')} ${link.title}`; open.href = link.url;
    open.onclick = () => { if (typeof rememberReadingSpot === 'function') rememberReadingSpot(); d.close(); };
    if (!d.open) d.showModal();
    return d;
}

// A card: the whole left part (logo, name, site) is the link; 📖 and 🗑 are small icons on the right; 🌐 on a site that opens
// directly (no translation by the proxy there) explains the «Переклад» bookmark.
function savedLinkCard(link, preview = false, builtIn = false) {
    const card = document.createElement('div'); card.className = builtIn ? 'saved-link saved-link-default' : 'saved-link';
    const main = document.createElement(preview ? 'div' : 'a'); main.className = 'saved-link-main';
    if (!preview) {
        // A tab of its own: opened in the app's own window (installed app on the tablet) a library page closed at once
        // with «недійсний …» (owner, 2026-12-09).
        main.href = (!link.direct && readingProxyUrl(link.url)) || link.url; main.target = '_blank'; main.rel = 'noopener noreferrer';
        main.addEventListener('click', (e) => {
            if (!link.direct) openReadingProxyLink(e, link.url);
            if (typeof rememberReadingSpot === 'function') rememberReadingSpot();
            if (!builtIn) checkLinkProxy(link.url);
            if (setLinkMark(link.url, { seen: Date.now() })) { card.classList.add('saved-link-seen'); seen.hidden = false; }   // no redraw: the tab is leaving
        });
    }
    const seenNow = !preview && isLinkSeen(link.url);
    if (seenNow) card.classList.add('saved-link-seen');
    const text = document.createElement('span'); text.className = 'saved-link-text';
    const name = document.createElement('b'); name.className = 'saved-link-title'; name.textContent = link.title;
    const sub = document.createElement('small'); sub.className = 'saved-link-host';
    let host = ''; try { host = new URL(link.url).hostname.replace(/^www\./, ''); } catch (e) {}
    // «відкривається напряму»: a site the proxy could have opened, but which refused it (a bot check, «access denied»).
    let refused = false;
    try { const u = new URL(link.url), v = proxyVerdictFor(u.hostname); refused = !!v && v.ok === false && (v.served === true || READING_PROXY_HOSTS.includes(u.host)); } catch (e) {}
    const translated = !link.direct && !!readingProxyUrl(link.url);
    sub.textContent = host + (translated ? ` · 🌐 ${t('linksTranslated')}` : refused || link.direct ? ` · ↗ ${t('linksDirect')}` : '') + (link.page ? ` · 📖 ${t('page')} ${link.page}` : '');
    const seen = document.createElement('span'); seen.className = 'saved-link-seen-mark'; seen.textContent = '✓ ' + t('linksVisited'); seen.hidden = !seenNow;
    text.append(name, sub);
    const about = linkAbout(link);
    if (about) { const a = document.createElement('small'); a.className = 'saved-link-about'; a.textContent = about; text.append(a); }
    text.append(seen);
    const go = document.createElement('span'); go.className = 'saved-link-go'; go.setAttribute('aria-hidden', 'true'); go.textContent = '↗';
    main.append(savedLinkLogo(link.url, link.title), text, go);
    if (!preview) main.setAttribute('aria-label', `${t('linksOpen')} ${link.title}`);
    card.append(main);
    if (!preview) {
        const fav = document.createElement('button'); fav.type = 'button'; fav.className = 'saved-link-icon-btn saved-link-fav';
        const syncFav = () => { const on = isLinkFav(link.url); fav.textContent = on ? '❤️' : '🤍'; fav.setAttribute('aria-pressed', String(on));
            fav.title = t(on ? 'linksUnfav' : 'linksFav'); fav.setAttribute('aria-label', fav.title); };
        syncFav();
        fav.addEventListener('click', () => { if (setLinkMark(link.url, { fav: isLinkFav(link.url) ? 0 : 1 })) refreshLinkViews(); });
        card.append(fav);
    }
    if (!preview && !translated) {
        const how = document.createElement('button'); how.type = 'button'; how.className = 'saved-link-icon-btn saved-link-howto'; how.textContent = '🌐';
        how.title = t('linksHowTo'); how.setAttribute('aria-label', t('linksHowTo'));
        how.addEventListener('click', () => translateHowDialog(link));
        card.append(how);
    }
    // «Без перекладу»: the site itself, not through the proxy (owner, 2026-12-20: BBC audio did not play through it and its
    // pages loaded slowly) — a tab of its own, outside the app, so ✕ comes back here.
    // A `direct` site the other way round: the site itself first, «🌐 З перекладом» through the proxy beside it.
    if (!preview && link.direct && readingProxyUrl(link.url)) {
        const via = document.createElement('a'); via.className = 'saved-link-plain saved-link-via'; via.textContent = '🌐 ' + t('sharedPageGo');
        via.href = readingProxyUrl(link.url); via.target = '_blank'; via.rel = 'noopener noreferrer'; via.title = t('sharedPageAsk');
        via.addEventListener('click', (e) => { openReadingProxyLink(e, link.url); if (typeof rememberReadingSpot === 'function') rememberReadingSpot(); setLinkMark(link.url, { seen: Date.now() }); });
        card.append(via);
    }
    if (!preview && translated) {
        const plain = document.createElement('a'); plain.className = 'saved-link-plain'; plain.textContent = t('linksPlain');
        plain.href = link.url; plain.target = '_blank'; plain.rel = 'noopener noreferrer'; plain.title = t('linksPlainTitle');
        plain.addEventListener('click', () => { if (typeof rememberReadingSpot === 'function') rememberReadingSpot(); setLinkMark(link.url, { seen: Date.now() }); });
        card.append(plain);
    }
    if (builtIn && !preview) {
        const hide = document.createElement('button'); hide.type = 'button'; hide.className = 'saved-link-icon-btn saved-link-remove'; hide.textContent = '🗑';
        hide.title = t('linksHide'); hide.setAttribute('aria-label', hide.title);
        hide.addEventListener('click', () => { if (setLinkMark(link.url, { hide: 1, fav: 0 })) refreshLinkViews(); });
        card.append(hide);
    }
    if (preview || builtIn) return card;
    if (link.bookKey) {
        const page = document.createElement('button'); page.type = 'button'; page.className = 'saved-link-icon-btn saved-link-page'; page.textContent = '📖';
        page.title = `${t('linksToBook')}: ${shelfTitle(link.bookName || '')}${link.page ? ', ' + t('page') + ' ' + link.page : ''}`; page.setAttribute('aria-label', page.title);
        page.addEventListener('click', () => openSavedLinkPage(link));
        card.append(page);
    }
    const del = document.createElement('button'); del.type = 'button'; del.className = 'saved-link-icon-btn saved-link-remove'; del.textContent = '🗑';
    del.title = t('linksRemove'); del.setAttribute('aria-label', t('linksRemove'));
    del.addEventListener('click', () => removeSavedLink(link.url));
    card.append(del);
    return card;
}
// The «Посилання» tab of the shelf (js/book-shelf.js registerShelfTab): on the start screen and in the library window.
// In groups (owner, 2026-12-20: «погрупувати за змістом»): ❤ first (the reader's own and the defaults they liked), then the
// reader's own links, then the defaults by what they are for (LINK_GROUPS), libraries last. A heading only over a non-empty group.
function renderSavedLinks(list, note) {
    const links = listSavedLinks(), defaults = defaultLinksShown(links);
    if (note) note.textContent = links.length ? '' : t('linksEmpty');
    const out = [];
    const group = (label, cards, kind) => {
        if (!cards.length) return;
        const h = document.createElement('h4'); h.className = 'saved-links-group'; h.dataset.group = kind; h.textContent = label;
        out.push(h, ...cards);
    };
    const own = links.map(link => savedLinkCard(link)), builtIn = defaults.map(link => savedLinkCard(link, false, true));   // not map(savedLinkCard): the index would be «preview»
    const ownFav = links.map(l => isLinkFav(l.url)), defFav = defaults.map(l => isLinkFav(l.url));
    group(t('linksGroupFav'), [...own.filter((c, i) => ownFav[i]), ...builtIn.filter((c, i) => defFav[i])], 'fav');
    group(t('linksGroupOwn'), own.filter((c, i) => !ownFav[i]), 'own');
    for (const g of LINK_GROUPS) group(linkGroupLabel(g), builtIn.filter((c, i) => !defFav[i] && defaults[i].group === g), g);
    const hidden = hiddenDefaultLinks();
    if (hidden.length) {
        const back = document.createElement('button'); back.type = 'button'; back.className = 'btn-ghost saved-links-restore';
        back.textContent = t('linksRestore').replace('{n}', hidden.length);
        back.addEventListener('click', () => { for (const d of hidden) setLinkMark(d.url, { hide: 0 }); refreshLinkViews(); });
        out.push(back);
    }
    list.replaceChildren(...out);
    for (const link of [...links.slice(0, 30), ...defaults]) checkLinkProxy(link.url);   // only those not asked about for a day go to the server (BAnQ never)
}
// «➕ До моїх посилань» (owner, 2026-12-20: «добавити адресу посилання тоді, коли я із навчального сайту був переадресований
// на інший … там важко виділити адресу і скопіювати»): the panel on a proxied page (proxy-assets/translate.js) opens the app
// with ?addlink=<the page's own address>&title=<its title>. «Мої книги → Посилання» opens with the form filled in; nothing is
// saved until the reader taps «Зберегти» (any page could link here with an address of its choosing).
let pendingLinkAdd = null;
function takeLinkAddRequest(search = location.search) {
    let q; try { q = new URLSearchParams(search); } catch (e) { return null; }
    const url = savedLinkUrl(q.get('addlink'));
    if (!q.has('addlink')) return null;
    q.delete('addlink'); q.delete('title');
    try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch (e) {}   // a reload does not ask again
    if (!url) return null;
    let title = ''; try { title = String(new URLSearchParams(search).get('title') || '').replace(/\s+/g, ' ').trim().slice(0, 200); } catch (e) {}
    return { url, title };
}
function openLinkAddRequest() {
    const add = takeLinkAddRequest();
    if (!add) return;
    pendingLinkAdd = add; shelfView = 'link';
    if (typeof openLibrary === 'function') openLibrary('shelf'); else renderRecentBooks();
}
window.addEventListener('load', () => { setTimeout(openLinkAddRequest, 0); }, { once: true });

registerShelfTab({
    kind: 'link', label: 'shelfLinks',
    count: () => { const own = listSavedLinks(); return own.length + defaultLinksShown(own).length; },
    renderHome(host) {
        const note = document.createElement('p'); note.className = 'recent-empty';
        const list = document.createElement('div'); list.className = 'saved-links-list';
        host.append(savedLinkAdder(), note, list);
        renderSavedLinks(list, note);
    },
    renderLibrary(status, list, tabs) {
        const note = document.createElement('p'); note.className = 'shelf-note';
        status.replaceChildren(tabs, savedLinkAdder(), note);
        renderSavedLinks(list, note);
    },
});
renderRecentBooks();   // the shelf drew the start screen before this tab registered (links but no books yet)
