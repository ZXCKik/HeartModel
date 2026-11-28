// 结构文案与分类。所有解剖描述仅用于科普展示，不用于医疗诊断。
export const CATEGORY = {
  chamber: { label: '心腔', en: 'CHAMBER', color: '#e7a08e' },
  valve: { label: '瓣膜', en: 'VALVE', color: '#ead6ad' },
  vessel: { label: '大血管', en: 'GREAT VESSEL', color: '#d8877e' },
  coronary: { label: '冠状血管', en: 'CORONARY', color: '#ef7f72' },
  conduction: { label: '传导系统', en: 'CONDUCTION', color: '#e7bf6c' },
};

const p = (id, name, english, latin, category, opts) => ({
  id, name, english, latin, category,
  summary: '', details: [], facts: [], cycle: '', internal: false, ...opts,
});

export const PARTS = [
  p('right-atrium', '右心房', 'Right atrium', 'Atrium dextrum', 'chamber', {
    nodes: ['right-atrium'],
    tint: '#b75a51',
    summary: '上下腔静脉与冠状静脉窦的汇入站，接纳全身回流的缺氧血。',
    details: [
      '右心房位于心脏右后上方，壁薄而充盈性好。上腔静脉、下腔静脉与冠状静脉窦分别开口于此，将头颈、上肢、躯干、下肢以及心肌本身的静脉血带回心脏。',
      '窦房结位于上腔静脉与右心房交界处的界沟上端，是正常心脏节律的“起搏器”。右心耳是右心房向前突出的囊袋状结构，也是房颤时血栓容易形成的位置之一。',
      '舒张期，右心房内的血液经三尖瓣流入右心室；心房收缩会为心室补充最后约 15%–20% 的充盈量。',
    ],
    facts: [
      ['位置', '心脏右后上方'],
      ['关键结构', '窦房结 · 界沟 · 右心耳'],
      ['主要入口', '上、下腔静脉，冠状静脉窦'],
    ],
    cycle: '心房收缩期主动将血液推入右心室。',
  }),
  p('right-ventricle', '右心室', 'Right ventricle', 'Ventriculus dexter', 'chamber', {
    nodes: ['right-ventricle', 'right-papillary-muscles'],
    tint: '#a94d47',
    summary: '把缺氧血泵入肺动脉，送往肺脏完成气体交换。',
    details: [
      '右心室位于心脏右前下方，横断面呈月牙形，包绕在左心室右前方。其壁厚约 3–5 mm，只有左心室的三分之一左右，因为它只需把血液泵过阻力较低的肺循环。',
      '右心室内面有粗大的肉柱和乳头肌，腱索将三尖瓣叶牵拉固定；流出道向上逐渐平滑，通向肺动脉瓣。',
      '虽然压力低，但右心室每搏输出量与左心室相同。肺动脉高压时，右心室会代偿性肥厚。',
    ],
    facts: [
      ['壁厚', '约 3–5 mm'],
      ['每搏输出量', '与左心室相同，约 70 mL'],
      ['入口 / 出口', '三尖瓣 / 肺动脉瓣'],
    ],
    cycle: '在心室收缩期将血液射入肺动脉干。',
  }),
  p('left-atrium', '左心房', 'Left atrium', 'Atrium sinistrum', 'chamber', {
    nodes: ['left-atrium'],
    tint: '#c16056',
    summary: '四条肺静脉的汇合处，把富含氧气的血液送入左心室。',
    details: [
      '左心房位于心脏后部，是四个心腔中最靠后的腔室。通常有四条肺静脉开口于此，把肺内完成气体交换的含氧血送回心脏。',
      '左心房既是血液的储存库，也承担“助力泵”的作用。心房收缩可为左心室额外提供约 15%–20% 的舒张末期充盈量。',
      '左心耳是左心房前外侧的盲端小囊，房颤时血液易在其中淤滞；左房增大也是多种心血管疾病的重要超声征象。',
    ],
    facts: [
      ['位置', '心脏最靠后的心腔'],
      ['肺静脉开口', '通常为 4 条'],
      ['房壁厚度', '约 2–3 mm'],
    ],
    cycle: '在舒张末期收缩，为左心室补充充盈。',
  }),
  p('left-ventricle', '左心室', 'Left ventricle', 'Ventriculus sinister', 'chamber', {
    nodes: ['left-ventricle', 'left-papillary-muscles'],
    tint: '#b04e45',
    summary: '壁最厚、力量最强的泵腔，把动脉血经主动脉送往全身。',
    details: [
      '左心室构成心尖和心脏左缘，其肌壁厚约 8–15 mm，是右心室的三倍左右。它需要产生足够高的压力，才能驱动体循环并克服全身血管阻力。',
      '二尖瓣开放时，含氧血由左心房进入左心室；心室收缩时二尖瓣关闭，主动脉瓣开放，血液被射入主动脉。乳头肌与腱索协同牵拉二尖瓣叶，防止瓣叶在高压下翻转。',
      '左心室射血分数（LVEF）是评估心脏泵血功能的核心指标，正常值通常在 55%–70% 之间。',
    ],
    facts: [
      ['壁厚', '约 8–15 mm'],
      ['正常射血分数', '约 55%–70%'],
      ['入口 / 出口', '二尖瓣 / 主动脉瓣'],
    ],
    cycle: '在收缩期产生体循环所需的压力，将血液射入主动脉。',
  }),

  p('tricuspid-valve', '三尖瓣', 'Tricuspid valve', 'Valva tricuspidalis', 'valve', {
    nodes: ['tricuspid-valve'],
    tint: '#e9d7b3',
    internal: true,
    summary: '右心房与右心室之间的单向阀门，由三片瓣叶组成。',
    details: [
      '三尖瓣由前瓣、后瓣和隔瓣三片瓣叶构成，附着于右房室口纤维环。瓣叶通过腱索与右心室的前、后、隔乳头肌相连。',
      '心室舒张时瓣叶开放，血液从右心房流向右心室；心室收缩时瓣叶相互贴合，阻止血液倒流回右心房。',
      '三尖瓣反流在健康人群中并不少见，但反流明显时可能提示右心室扩大、肺动脉高压或瓣膜本身病变。',
    ],
    facts: [
      ['瓣叶', '前瓣 · 后瓣 · 隔瓣'],
      ['附着', '腱索连接三组乳头肌'],
      ['开放时期', '全部舒张期'],
    ],
    cycle: '舒张期开放，心室收缩开始时闭合。',
  }),
  p('pulmonary-valve', '肺动脉瓣', 'Pulmonary valve', 'Valva trunci pulmonalis', 'valve', {
    nodes: ['pulmonary-valve'],
    tint: '#ece0c6',
    internal: true,
    summary: '右心室射血出口处的半月瓣，防止血液倒流回右心室。',
    details: [
      '肺动脉瓣位于右心室流出道与肺动脉干的交界处，由三个半月形瓣叶组成，没有腱索牵拉，依靠瓣叶形态与压力差完成开闭。',
      '右心室收缩、压力升高时瓣叶被推开放；射血结束后，随着右心室压力下降，瓣叶在反向血流的作用下迅速关闭。',
      '正常瓣膜关闭会形成第二心音的肺动脉瓣成分（P2）。肺动脉瓣狭窄或反流会影响右心室负荷。',
    ],
    facts: [
      ['形态', '3 个半月形瓣叶'],
      ['开放时期', '右心室射血期'],
      ['关闭机制', '压力差 + 瓣叶回弹'],
    ],
    cycle: '射血期开放，射血结束后立即关闭。',
  }),
  p('mitral-valve', '二尖瓣', 'Mitral valve', 'Valva mitralis', 'valve', {
    nodes: ['mitral-valve'],
    tint: '#ead8b4',
    internal: true,
    summary: '左心房与左心室之间的“单向阀门”，由前后两片瓣叶构成。',
    details: [
      '二尖瓣由前瓣和后瓣构成，形似主教冠而得名。它附着在左房室口的纤维环上，通过腱索连接左心室的乳头肌。',
      '舒张期，二尖瓣开放，含氧血由左心房快速充盈左心室；收缩期，瓣叶在左心室高压下闭合，保持单向血流。腱索和乳头肌像“降落伞的绳索”一样防止瓣叶脱入左心房。',
      '二尖瓣脱垂、狭窄或反流都会影响左心房的压力与左心室的充盈，是最常见的瓣膜病之一。',
    ],
    facts: [
      ['瓣叶', '前瓣 · 后瓣'],
      ['开放面积', '正常约 4–6 cm²'],
      ['开放时期', '全部舒张期'],
    ],
    cycle: '舒张期开放，心室等容收缩前关闭。',
  }),
  p('aortic-valve', '主动脉瓣', 'Aortic valve', 'Valva aortae', 'valve', {
    nodes: ['aortic-valve'],
    tint: '#ece0c8',
    internal: true,
    summary: '左心室通往主动脉的半月瓣，承受最高压力却只由三片薄瓣叶组成。',
    details: [
      '主动脉瓣位于左心室与升主动脉之间，通常由左冠瓣、右冠瓣和无冠瓣三片半月形瓣叶组成。左、右冠状动脉分别起自相应主动脉窦。',
      '左心室收缩时，瓣叶被高速血流推开；舒张期，主动脉内的压力使瓣叶迅速合拢，防止血液倒流回左心室。',
      '主动脉瓣关闭形成第二心音的主要成分（A2）。瓣叶钙化或增厚可造成主动脉瓣狭窄，严重时需要瓣膜置换或经导管瓣膜植入。',
    ],
    facts: [
      ['瓣叶', '左冠瓣 · 右冠瓣 · 无冠瓣'],
      ['相关结构', '主动脉窦、冠状动脉开口'],
      ['开放时期', '左心室射血期'],
    ],
    cycle: '射血期开放，舒张期闭合。',
  }),

  p('aorta', '主动脉', 'Aorta', 'Aorta', 'vessel', {
    nodes: ['aorta'],
    tint: '#c8433d',
    summary: '人体最大的动脉，从左心室出发，把含氧血输送至全身。',
    details: [
      '主动脉起自左心室流出道，依次分为升主动脉、主动脉弓和降主动脉。主动脉弓上发出头臂干、左颈总动脉与左锁骨下动脉，供应头颈和上肢。',
      '主动脉壁富含弹性纤维，能够在收缩期扩张、舒张期回缩，从而缓冲脉搏压力并维持冠状动脉灌注。',
      '模型展示了升主动脉和主动脉弓部分。主动脉瘤、主动脉夹层等疾病会危及生命，常与高血压、结缔组织病相关。',
    ],
    facts: [
      ['直径', '约 2.5–3.5 cm（升主动脉）'],
      ['弓部三分支', '头臂干、左颈总、左锁骨下'],
      ['主要功能', '缓冲脉压、输送体循环血液'],
    ],
    cycle: '心室射血时扩张，舒张期回弹维持血流。',
  }),
  p('pulmonary-trunk', '肺动脉干', 'Pulmonary trunk', 'Truncus pulmonalis', 'vessel', {
    nodes: ['pulmonary-trunk'],
    tint: '#d48072',
    summary: '连接右心室与肺脏，是唯一运送缺氧血的动脉。',
    details: [
      '肺动脉干起自右心室流出道，在主动脉弓下方分为左、右肺动脉，分别进入两侧肺门。它是成人体内唯一携带缺氧血的动脉。',
      '与体循环相比，肺循环压力低、阻力小，肺动脉壁也更薄。肺动脉瓣位于其起始处。',
      '模型中，肺动脉干以较柔和的颜色呈现，因为它所输送的血液尚未在肺内完成氧合。',
    ],
    facts: [
      ['起点', '右心室流出道'],
      ['分支', '左、右肺动脉'],
      ['特点', '唯一携带缺氧血的动脉'],
    ],
    cycle: '右心室射血时充盈并扩张。',
  }),
  p('vena-cavae', '腔静脉', 'Venae cavae', 'Venae cavae', 'vessel', {
    nodes: ['superior-vena-cava', 'inferior-vena-cava'],
    tint: '#546bb0',
    summary: '上腔静脉与下腔静脉，把全身的缺氧血送回右心房。',
    details: [
      '上腔静脉收集头颈、上肢和胸部的静脉血，在右心房上方汇入；下腔静脉收集腹部、盆部和下肢的静脉血，从下方汇入右心房。',
      '与动脉相比，静脉壁更薄、管腔更大，压力也更低。这两条大静脉共同承担了几乎全部体循环静脉回流。',
      '中心静脉压的评估常依赖上、下腔静脉与右心房的关系；在先天性心脏病和重症监测中具有重要意义。',
    ],
    facts: [
      ['上腔静脉', '回收头颈、上肢与胸部'],
      ['下腔静脉', '回收腹部、盆部与下肢'],
      ['汇入', '右心房'],
    ],
    cycle: '在舒张期持续将静脉血回送入右心房。',
  }),
  p('pulmonary-veins', '肺静脉', 'Pulmonary veins', 'Venae pulmonales', 'vessel', {
    nodes: ['pulmonary-veins'],
    tint: '#d07a6f',
    summary: '四条接送氧合血的静脉，将血液从肺运回左心房。',
    details: [
      '通常有左上、左下、右上、右下四条肺静脉汇入左心房。它们是成人唯一携带含氧血的静脉。',
      '肺静脉与左心房连接处是房颤触发灶的常见位置。导管消融治疗房颤的核心步骤之一，就是进行肺静脉隔离。',
      '模型中的肺静脉走行于左心房后方，是定位左心房与肺循环关系的重要标志。',
    ],
    facts: [
      ['数量', '通常 4 条'],
      ['携带血液', '含氧血'],
      ['临床相关', '房颤肺静脉隔离'],
    ],
    cycle: '在舒张期将肺内血液持续送回左心房。',
  }),
  p('coronary-arteries', '冠状动脉', 'Coronary arteries', 'Arteriae coronariae', 'coronary', {
    nodes: ['right-coronary-artery', 'left-main-coronary-artery', 'left-anterior-descending-artery', 'circumflex-artery'],
    tint: '#d8463d',
    summary: '走行于心脏表面的供血网络，为心肌输送氧气与营养。',
    details: [
      '左冠状动脉起自左主动脉窦，分为前降支（LAD）和回旋支（LCx）；右冠状动脉起自右主动脉窦，沿右房室沟走行。',
      'LAD 主要供应左心室前壁和室间隔，被称作“生命之枝”；回旋支供应左心室侧壁和后壁；右冠状动脉通常供应右心室、下壁，并发出窦房结支与房室结支。',
      '冠状动脉血流主要发生在舒张期。心肌对缺氧非常敏感，主干或近端主要分支阻塞可导致急性心肌梗死。',
    ],
    facts: [
      ['左冠状动脉', '前降支 + 回旋支'],
      ['右冠状动脉', '右心室、下壁、传导节点'],
      ['主要灌注时相', '舒张期'],
    ],
    cycle: '舒张期灌注增加，为高强度工作的心肌供氧。',
  }),
  p('cardiac-veins', '心静脉', 'Cardiac veins', 'Venae cordis', 'coronary', {
    nodes: ['coronary-sinus', 'cardiac-veins'],
    tint: '#4e66b4',
    summary: '收集心肌代谢后的缺氧血，经冠状静脉窦回流右心房。',
    details: [
      '心静脉系统包括心大静脉、心中静脉、心小静脉等，它们沿心脏表面的沟槽走行，最终汇入位于左心房后下缘的冠状静脉窦。',
      '冠状静脉窦开口于右心房，并带有退化的冠状静脉瓣。部分心前静脉可直接开口于右心房。',
      '心静脉系统也是心脏电生理手术的重要通路，例如经冠状静脉窦放置左心室外膜起搏导线。',
    ],
    facts: [
      ['主要汇合处', '冠状静脉窦'],
      ['终点', '右心房'],
      ['回收比例', '大部分心肌静脉血'],
    ],
    cycle: '持续回收心肌静脉血，最终流入右心房。',
  }),
  p('conduction-system', '传导系统', 'Conduction system', 'Systema conductionis cordis', 'conduction', {
    nodes: ['sa-node', 'av-node', 'bundle-of-his', 'right-bundle-branch', 'left-bundle-branch', 'purkinje-fibers'],
    tint: '#e1b257',
    internal: true,
    summary: '心脏自带的“电网”，让四个腔室按次序协调跳动。',
    details: [
      '窦房结（SA node）位于右心房界沟上端，是正常起搏点，每分钟产生约 60–100 次冲动。冲动传向心房肌，引起双侧心房收缩。',
      '房室结（AV node）位于房间隔下部，会延迟约 0.1 秒传导，使心房的收缩先于心室，保证心室获得充分充盈。随后冲动经希氏束、左右束支和浦肯野纤维快速激动心室肌。',
      '这套传导系统使得心房与心室能够分阶段收缩。若发生传导阻滞或异常环路，可能导致心动过缓、传导阻滞或心动过速。',
    ],
    facts: [
      ['起搏点', '窦房结（60–100 次/分）'],
      ['关键延迟', '房室结约 0.1 秒'],
      ['末端', '浦肯野纤维'],
    ],
    cycle: '窦房结放电 → 心房收缩 → 房室结延迟 → 心室收缩。',
  }),
];

export const PARTS_BY_ID = Object.fromEntries(PARTS.map(part => [part.id, part]));
export const PARTS_BY_NODE = Object.fromEntries(
  PARTS.flatMap(part => part.nodes.map(node => [node, part]))
);

export const CHAMBERS = ['right-atrium', 'right-ventricle', 'left-atrium', 'left-ventricle'];

export const ATTRIBUTION = {
  modelTitle: 'BodyParts3D 解剖数据',
  modelCredit: '© The Database Center for Life Science (DBCLS), Japan · CC BY 4.0',
  modelUrl: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/',
  adaptationCredit: '心腔、瓣膜与血管网格的整理与再加工：w3lld1 / Heart Atlas · CC BY-SA 4.0',
  adaptationUrl: 'https://github.com/w3lld1/heart-atlas/blob/main/LICENSE-CONTENT',
  adaptationLicenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
};
