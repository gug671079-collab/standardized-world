

/* The real-world dimensions are millimetres. Artwork depicts the specified face.

   Short-radius corners of manufactured objects are represented by their rectangular

   bounding box. Round objects use a circular silhouette throughout the game. */

(() => {

  const sources = {

    paper: 'https://www.cip4.org/files/cip4/documents/JDF%20Specification%201.8%20www.pdf#page=848',

    envelope: 'https://www.allcolourenvelopes.co.uk/pages/envelope-size-guide-1',

    pallet: 'https://www.epal-pallets.org/eu-en/media-centre/product-sheets',

    crate: 'https://www.auer-packaging.com/en/Euro-containers-solid.html',

    photo: 'https://www.mpix.com/photo-prints',

    sign: 'https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/782724/traffic-signs-manual-chapter-03.pdf#page=74',

    board: 'https://assets.fiba.basketball/image/upload/documents-corporate-fiba-official-rules-2024-official-basketball-rules-and-basketball-equipment.pdf#page=8'

  };

  function define(id, name, w, h, view, source, shape = 'rect') {

    const longer=Math.max(w,h);

    // Match the alpha margin (one pixel-rounded 32nd of the face on each side).

    const paddedScale=edge=>{

      const facePixels=Math.round(960*edge/longer);

      return 1+2*Math.round(facePixels/32)/facePixels;

    };

    return {id,name,w,h,shape,image:'cutouts/'+id+'.webp',get photo(){return this.image;},

      artScaleX:paddedScale(w),artScaleY:paddedScale(h),view,source:sources[source]||source};

  }

  const records = [

    define('a4', 'A4 纸', 210, 297, 'ISO 216 · 纸面', 'paper'),

    define('a3', 'A3 海报', 420, 297, 'ISO 216 · 横版印刷面', 'paper'),

    define('sign', '限速标志', 600, 600, '英国交通标志 670 · 600 mm 正面', 'sign', 'circle'),

    define('pallet', '欧标托盘', 1200, 800, 'EPAL 1 · 俯视外廓', 'pallet'),

    define('backboard', '篮球篮板', 1800, 1050, 'FIBA 标称尺寸 · 板面', 'board'),

    define('table', '乒乓球台', 2740, 1525, 'ITTF · 比赛台面', 'https://www.ittf.com/2021/07/22/table-tennis-101/'),

    define('container', '20 英尺集装箱', 6058, 2591, '20 英尺标准干货箱 · 外部侧面', 'https://www.cimctaicang.com/products/20-gp-container.html'),

    define('card', '银行卡', 85.6, 53.98, 'ID-1 · 卡片正面', 'https://www.iso.org/standard/31432.html'),

    define('a5', 'A5 方格纸', 210, 148, 'ISO 216 · 横版纸面', 'paper'),

    define('phone', 'iPhone X', 70.9, 143.6, 'Apple · 机身正面', 'https://support.apple.com/en-gb/111864'),

    define('coin', '1 元硬币', 22.25, 22.25, '2019 年版人民币 · 面额面', 'https://www.pbc.gov.cn/rmyh/2019rmb/RMB2019.pdf', 'circle'),

    define('photo', '6 英寸照片', 152.4, 101.6, '4 × 6 英寸 · 冲印面', 'photo'),

    define('ace', '扑克牌', 63, 88, 'Bicycle · 厂商公称牌面', 'https://de.bicyclecards.com/wp-content/uploads/sites/2/EU2024RETL002_RetailCat25_DE_ES_LowRes_Originals.pdf'),

    define('can', '可乐罐', 57.3, 57.3, '美版健怡 355 mL 细长罐 · 俯视最大外径', 'https://www.royalvendors.com/wp-content/uploads/2024/07/193pvs-002.pdf', 'circle'),

    define('a6', 'A6 明信片', 148, 105, 'ISO 216 · 邮寄面', 'paper'),

    define('env', 'C5 信封', 229, 162, 'C5 · 封口面', 'envelope'),

    define('pizza', '12 英寸披萨', 304.8, 304.8, '必胜客美国标称直径 · 俯视', 'https://www.pizzahut.com/c/content/pizza-hut-sizes', 'circle'),

    define('airm3', 'MacBook Air', 304.1, 215, 'Apple 13 英寸 M3（2024）· 合盖俯视', 'https://support.apple.com/en-us/118551'),

    define('keyg915', '罗技无线键盘', 475, 150, 'Logitech G915 X LIGHTSPEED · 键盘俯视', 'https://support.logi.com/hc/pl/articles/25605931386007-Dane-techniczne-G915-X-LIGHTSPEED'),

    define('curling', '花岗岩冰壶', 278, 278, 'Kays Common Green · 苏格兰花岗岩冰壶俯视实测', 'https://platsforidrott.se/download/18.4e3c3b0d197162cec962bc/1748431663069/Is%20och%20sten%20i%20symbios%20SCF%202023.pdf#page=10', 'circle'),

    define('campuspad', '国誉 B5 报告本', 182, 257, 'KOKUYO Campus レ-50B · B5 报告纸面', 'https://www.kokuyo.com/stationery/category/notebook-paper/reportpad/9868/'),

    define('recordlp', '12 英寸黑胶唱片', 301.6, 301.6, 'RIAA 33⅓ 转 LP · 盘面外径标称 301.6 mm', 'https://pspatialaudio.com/RIAA%20Bulletins%20E1%20%26%20E4_1978%20LP%20dimensional%20standards%281%29.pdf#page=2', 'circle'),

    define('dartboard', '比赛飞镖盘', 450, 450, 'Winmau Blade 6 · 完整盘面', 'https://winmau.com/products/winmau-blade-6-dartboard-z0152', 'circle'),

    define('smallcrate', '小周转箱', 400, 300, 'AUER EG 43/32 · 俯视外廓', 'crate'),

    define('wafer300', '300 mm 硅晶圆', 300, 300, 'Siltronic · 双面抛光硅片的圆面', 'https://www.siltronic.com/en/products/polished-wafers.html', 'circle'),

    define('drumskin', '14 英寸军鼓鼓皮', 355.6, 355.6, 'Remo Ambassador BA-0114-00 · 标称鼓面直径', 'https://remo.com/partnumber/ba-0114-00', 'circle'),

    define('crate', '欧标周转箱', 600, 400, 'AUER EG 64/17 · 俯视外廓', 'crate'),

    define('a2', 'A2 海报', 420, 594, 'ISO 216 · 竖版印刷面', 'paper'),

    define('half', '半托盘', 800, 600, 'EPAL 6 · 俯视外廓', 'pallet'),

    define('dgtchess', '国际象棋棋盘', 520, 520, 'DGT Smart Board · 带坐标款盘面', 'https://www.digitalgametechnology.com/products/home-use-e-boards/smart-board-with-indices'),

    define('casecabin', '硬壳登机箱', 390, 550, 'RIMOWA Essential Cabin · 收回拉杆的正面外廓', 'https://www.rimowa.com/ww/en/luggage/colour/black/cabin/83253631.html'),

    define('induction', '四区电磁灶', 592, 522, '博世 PUE611BB5E · 嵌入式玻璃灶面', 'https://media3.bosch-home.com/Documents/specsheet/en-GB/PUE611BB5E.pdf#page=1'),

    define('a1', 'A1 建筑图纸', 841, 594, 'ISO 216 · 横版图面', 'paper'),

    define('studplate', '大号积木底板', 380, 380, '乐高 Classic 11024 · 48 × 48 颗粒，厂家标称板面', 'https://www.lego.com/de-de/product/gray-baseplate-11024'),

    define('washer', '滚筒洗衣机', 598, 845, '博世 WAN28250GB · 标准安装高度的正面', 'https://media3.bosch-home.com/Documents/specsheet/en-GB/WAN28250GB.pdf#page=3'),

    define('a0', 'A0 工程图', 1189, 841, 'ISO 216 · 横版图面', 'paper'),

    define('television', '65 英寸电视', 1450.9, 831.4, '三星 Q60D 65″ · 不含底座的机身正面', 'https://www.samsung.com/uk/business/tvs/qled-tv/q60d-65-inch-qled-4k-tizen-os-smart-tv-qe65q60dauxxu/'),

    define('cubeshelf', '八格书架', 765, 1465, '宜家 KALLAX 802.758.87 · 竖放正面', 'https://www.ikea.com/gb/en/p/kallax-shelving-unit-white-80275887/'),

    define('desktop120', '120 cm 桌板', 1200, 600, '宜家 LAGKAPTEN 504.606.69 · 白染橡木纹桌面', 'https://www.ikea.com/gb/en/p/lagkapten-table-top-white-stained-oak-effect-50460669/'),

    define('door', '室内门', 762, 1981, 'Howdens 1981 × 762 门扇 · 正面', 'https://www.howdens.com/Joinery/Doors?door_location=Internal&height=1981mm&width=762mm'),

    define('solarpv', '单晶光伏板', 1134, 1762, '晶科 Tiger Neo 54HL4R-B · 受光面', 'https://www.jinkosolar.com/uploads/667d137b/JKM430-455N-54HL4R-B-F8-CN.pdf#page=2'),

    define('mat', '比赛柔道垫', 2000, 1000, 'IJF 比赛垫 · 上表面', 'https://78884ca60822a34fb0e6-082b8fd5551e97bc65e327988b444396.ssl.cf3.rackcdn.com/up/2025/04/IJF_Sport_and_Organisation_Rul-1745930760.pdf#page=82'),

    define('fridge', '对开门冰箱', 912, 1790, 'LG LRSXS2706S · 关门正面含顶部铰链', 'https://www.lg.com/us/business/download/resources/CT00021979/LRSXS2706_%20LG%20Builder%20Spec%20Sheet%5B20220108_054022%5D.pdf#page=2'),

    define('classboard', '教室磁性白板', 1810, 1199, 'Nobo Premium Plus 1915149 · 含边框正面', 'https://www.noboeurope.com/en-gb/products/design-ranges/premium-plus-whiteboards/nobo-premium-plus-enamel-magnetic-whiteboard-1800x1200mm/'),

    define('singlebed', '单人床垫', 900, 1900, '宜家 VESTERÖY 英规单人款 · 俯视面', 'https://www.ikea.com/gb/en/p/vesteroey-pocket-sprung-mattress-firm-light-blue-10450634/'),

    define('tractorwheel', '拖拉机后轮', 1747, 1747, '特瑞堡 TM600 460/85R38 · 含轮毂正面标称外径', 'https://www.trelleborg-tires.com/en/products-and-solutions/agriculture-and-forestry-tires/tractor-tires/agricultural-tractor/tm600', 'circle'),

    define('poolnine', '九英尺美式台球桌', 2876.55, 1606.55, 'Brunswick Black Wolf Pro 9 英尺 · 俯视外廓', 'https://www.brunswickbilliards.com/products/black-wolf-pro-9-foot-pool-table'),

    define('ply', '胶合板', 2440, 1220, 'WISA 云杉胶合板 · 2440 型板面', 'https://www.wisa.com/products/specifying-wisa/sizes-thicknesses-and-weights/'),

    define('flagone', '一号五星红旗', 2880, 1920, '国旗通用一号规格 · 展平旗面', 'https://www.sac.gov.cn/jdbnhbz/bzgs/art/2021/art_f4bbe011c1e94650bc6e30c11aee541a.html'),

    define('discusring', '铁饼投掷圈', 2500, 2500, '世界田联 TR32 · 圈内混凝土投掷面', 'https://worldathletics.org/download/download?filename=e7faf2e8-0385-4686-bbd0-acdb5d958e8f.pdf&urlslug=Competition+and+Technical+Rules+%E2%80%93+2026+Edition#page=195', 'circle'),

    define('juterug', '黄麻客厅地毯', 3000, 2000, '宜家 LOHALS 200×300 款 · 毯面', 'https://www.ikea.com/gb/en/p/lohals-rug-flatwoven-natural-00277395/'),

    define('cinemascreen', '120 英寸投影幕', 2777, 1614, 'Elite Screens ER120WH2 · 含固定黑框正面', 'https://www.elitescreens.com/wp-content/uploads/ES_Site_SableFrame2.pdf#page=1'),

  ];

  const items = Object.fromEntries(records.map(item => [item.id, item]));

  // Keep the original first tray. Each subsequent tray includes the previous

  // target and uses 0.5–2 times its face area. Each option belongs to one tray.

  const stages = [

    ['a4', ['card', 'a5', 'phone', 'coin', 'photo', 'ace', 'can', 'a6', 'env']],

    ['a3', ['a4', 'pizza', 'airm3', 'keyg915', 'curling', 'campuspad', 'recordlp']],

    ['sign', ['a3', 'dartboard', 'smallcrate', 'wafer300', 'drumskin', 'crate', 'a2']],

    ['pallet', ['sign', 'half', 'dgtchess', 'casecabin', 'induction', 'a1', 'studplate']],

    ['backboard', ['pallet', 'washer', 'a0', 'television', 'cubeshelf', 'desktop120', 'door']],

    ['table', ['backboard', 'solarpv', 'mat', 'fridge', 'classboard', 'singlebed', 'tractorwheel']],

    ['container', ['table', 'poolnine', 'ply', 'flagone', 'discusring', 'juterug', 'cinemascreen']],

  ];

  const levels = stages.map(([target, options], i) => ({

    id: i + 1, target, options, required: i === 0 ? null : stages[i - 1][0]

  }));

  window.ScaleGameData = { items, levels };

})();
