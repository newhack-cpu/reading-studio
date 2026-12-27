'use strict';

// Shared Vocab Verification, Single-Sense Context, Micro-Drill, Time-Budget & 4-Grade Analytics Engine.
// Single source of truth: app/assets/vocab-verify-engine.js === tablet-reading/lib/vocab-verify-engine.js (1:1 SHA-256).
// HARD RULE: NEVER mutates FSRS weights, retention targets, existing intervals, or historical events.
// Zero 2024-2027 sealed exam content.
const VocabVerifyEngine = (() => {
  const DAY_MS = 86_400_000;
  const BEIJING_UTC_OFFSET_MS = 8 * 3_600_000;
  const FSRS_BOUNDARY_MS = 4 * 3_600_000;

  const RATING_SCHEMA_VERSION = 2;
  const V430_RATING_SCHEMA_CUTOFF_MS = Date.parse('2026-12-25T00:00:00+08:00');
  const ZERO_SAMPLE_TEXT = '暂无样本';

  const GRADES_V2 = Object.freeze({
    1: Object.freeze({ label: '忘了／没想对', short: '忘了', desc: '没想起目标义、想错了，或看到答案才认出来' }),
    2: Object.freeze({ label: '揭晓前费力想对', short: '费力想起', desc: '揭晓前想对目标义，但想了很久、明显吃力' }),
    3: Object.freeze({ label: '正常想对', short: '想起来了', desc: '揭晓前独立想对，正常用力。担心会忘点「想早点再练」' }),
    4: Object.freeze({ label: '轻松想对', short: '很轻松', desc: '迅速、明确、不靠提示想对' }),
  });

  const LEGACY_GRADES_V1 = Object.freeze({
    1: '忘了',
    2: '模糊',
    3: '想起',
    4: '简单',
  });

  const BUDGET_PRESETS = Object.freeze([5, 10, 20, 30]);
  const DRILL_TYPES = Object.freeze({
    sentence_sense: Object.freeze({ id: 'sentence_sense', label: '短句判义', desc: '在无选项新句中判断目标词义项与语境线索' }),
    context_locator: Object.freeze({ id: 'context_locator', label: '原文定位', desc: '找出句中决定目标义项的关键信号词' }),
    collocation_cloze: Object.freeze({ id: 'collocation_cloze', label: '搭配填空', desc: '在高频学术搭配中补全目标词形' }),
  });

  // Verified built-in multi-sense bank (original academic examples; zero 2024-2027 exam content).
  // Every sense has a unique senseId so distinct senses of the same word (e.g. warrant verb vs noun) are NEVER conflated.
  const SENSE_BANK_LIST = [
    {
      word: 'warrant',
      wordId: 'w:warrant',
      senses: [
        {
          senseId: 'warrant:v:justify',
          pos: 'v.',
          meaningZh: '足以成为……的理由；使有必要；值得',
          collocation: 'warrant further investigation / warrant the extra cost',
          exposureSentence: {
            id: 'warrant-v-exp',
            en: 'The evidence does not warrant a second investigation.',
            zh: '这些证据不足以成为展开第二次调查的理由。',
            cue: 'evidence + does not ___ + a second investigation（证据是否足以支撑再查一次）',
          },
          nextDayTransferSentence: {
            id: 'warrant-v-d1',
            en: 'The small gain hardly warrants the extra cost.',
            zh: '这点微小的收益几乎不值得付出额外成本。',
            cue: 'small gain + hardly ___ + extra cost（微小收益与额外成本的权衡）',
            expectedKeywords: ['值得', '理由', '必要', '正当', '支撑', '这点小收益不足以成为额外花费的理由', '不足以成为额外花费的理由', '不足以成为额外成本的理由'],
          },
          day7TransferSentence: {
            id: 'warrant-v-d7',
            en: 'Minor fluctuations alone rarely warrant a complete overhaul of the policy.',
            zh: '仅凭轻微波动很少足以成为全面改革政策的理由。',
            cue: 'minor fluctuations + rarely ___ + complete overhaul',
            expectedKeywords: ['值得', '理由', '必要', '正当', '支撑', '这点小收益不足以成为额外花费的理由', '不足以成为额外花费的理由', '不足以成为额外成本的理由'],
          },
        },
        {
          senseId: 'warrant:n:legal_doc',
          pos: 'n.',
          meaningZh: '搜查令；逮捕令；授权令',
          collocation: 'a search warrant / an arrest warrant',
          exposureSentence: {
            id: 'warrant-n-exp',
            en: 'Officers must obtain a search warrant before entering the property.',
            zh: '警方进入该处房产前必须取得搜查令。',
            cue: 'obtain a search ___ + before entering（法律授权文件）',
          },
          nextDayTransferSentence: {
            id: 'warrant-n-d1',
            en: 'The judge declined to issue a search warrant without concrete proof.',
            zh: '在没有确凿证据的情况下，法官拒绝签发搜查令。',
            cue: 'judge + issue a search ___（司法签发令状）',
            expectedKeywords: ['搜查令', '逮捕令', '令状', '授权令'],
          },
          day7TransferSentence: {
            id: 'warrant-n-d7',
            en: 'Under the new rule, investigators still need a judicial warrant to inspect private logs.',
            zh: '根据新规，调查人员查看私人日志仍需司法令状。',
            cue: 'judicial ___ + inspect private logs',
            expectedKeywords: ['令状', '搜查令', '授权令'],
          },
        },
      ],
    },
    {
      word: 'subject',
      wordId: 'w:subject',
      senses: [
        {
          senseId: 'subject:adj:exposed_to',
          pos: 'adj.',
          meaningZh: '受制于……的；须经受……的；易遭受的',
          collocation: 'be subject to scrutiny / be subject to change',
          exposureSentence: {
            id: 'subject-adj-exp',
            en: 'All publicly funded grants are subject to annual independent audits.',
            zh: '所有公共资助经费都必须接受年度独立审计。',
            cue: 'are ___ to + annual independent audits（必须服从/接受审查）',
          },
          nextDayTransferSentence: {
            id: 'subject-adj-d1',
            en: 'Coastal railways remain subject to severe delays during typhoon season.',
            zh: '沿海铁路在台风季仍易受严重延误影响。',
            cue: 'remain ___ to + severe delays（易遭受/受制于）',
            expectedKeywords: ['受制于', '经受', '易受', '遭受', '服从', '接受'],
          },
          day7TransferSentence: {
            id: 'subject-adj-d7',
            en: 'Draft timetables are subject to final approval by the academic committee.',
            zh: '课程表草案须经学术委员会最终批准。',
            cue: 'are ___ to + final approval',
            expectedKeywords: ['须经', '受制于', '服从', '取决于', '接受'],
          },
        },
        {
          senseId: 'subject:n:participant',
          pos: 'n.',
          meaningZh: '实验对象，受试者；主题',
          collocation: 'test subjects / human subjects',
          exposureSentence: {
            id: 'subject-n-exp',
            en: 'Each subject in the sleep study wore a wrist sensor for two weeks.',
            zh: '睡眠研究中的每位受试者都佩戴了两周腕部传感器。',
            cue: 'Each ___ in the sleep study wore a sensor（参与实验的人）',
          },
          nextDayTransferSentence: {
            id: 'subject-n-d1',
            en: 'Researchers monitored how quickly the subjects adapted to dim lighting.',
            zh: '研究人员监测了受试者适应昏暗光线的速度。',
            cue: 'Researchers monitored + the ___ adapted（实验参与者）',
            expectedKeywords: ['受试', '实验对象', '被试', '对象'],
          },
          day7TransferSentence: {
            id: 'subject-n-d7',
            en: 'Before the trial began, every subject signed an informed consent form.',
            zh: '试验开始前，每位受试者都签署了知情同意书。',
            cue: 'every ___ signed an informed consent form',
            expectedKeywords: ['受试', '实验对象', '被试', '对象'],
          },
        },
      ],
    },
    {
      word: 'appropriate',
      wordId: 'w:appropriate',
      senses: [
        {
          senseId: 'appropriate:v:allocate_funds',
          pos: 'v.',
          meaningZh: '拨出（专款）；挪用，据为己有',
          collocation: 'appropriate funds for / appropriate public land',
          exposureSentence: {
            id: 'appropriate-v-exp',
            en: 'Lawmakers voted to appropriate emergency funds for flood barriers.',
            zh: '立法者投票决定为防洪堤拨出应急资金。',
            cue: 'voted to ___ + emergency funds（动词“拨专款”）',
          },
          nextDayTransferSentence: {
            id: 'appropriate-v-d1',
            en: 'The council appropriated two million dollars to modernize rural clinics.',
            zh: '议会拨款两百万美元用于改造农村诊所。',
            cue: 'council ___ two million dollars（拨款/专款划拨）',
            expectedKeywords: ['拨款', '拨出', '划拨', '挪用', '占用'],
          },
          day7TransferSentence: {
            id: 'appropriate-v-d7',
            en: 'Critics accused the developer of appropriating shared parkland for private parking.',
            zh: '批评者指责开发商将公共绿地挪作私人停车用途。',
            cue: 'accused ... of ___ shared parkland（侵占/挪用）',
            expectedKeywords: ['挪用', '占用', '据为己有', '拨用'],
          },
        },
        {
          senseId: 'appropriate:adj:suitable',
          pos: 'adj.',
          meaningZh: '恰当的，合适的',
          collocation: 'an appropriate response / appropriate measures',
          exposureSentence: {
            id: 'appropriate-adj-exp',
            en: 'Plain charts are more appropriate for a general audience than raw tables.',
            zh: '对于普通读者而言，简洁图表比原始数据表更合适。',
            cue: 'more ___ for a general audience（形容词“合适的”）',
          },
          nextDayTransferSentence: {
            id: 'appropriate-adj-d1',
            en: 'The committee judged the penalty appropriate to the scale of the breach.',
            zh: '委员会认为这项处罚与违规规模相称恰当。',
            cue: 'judged the penalty ___ to the scale',
            expectedKeywords: ['恰当', '合适', '适当', '相称'],
          },
          day7TransferSentence: {
            id: 'appropriate-adj-d7',
            en: 'Choosing an appropriate sample size prevents misleading statistical conclusions.',
            zh: '选择合适的样本量可避免得出误导性统计结论。',
            cue: 'Choosing an ___ sample size',
            expectedKeywords: ['恰当', '合适', '适当'],
          },
        },
      ],
    },
    {
      word: 'compromise',
      wordId: 'w:compromise',
      senses: [
        {
          senseId: 'compromise:v:endanger',
          pos: 'v.',
          meaningZh: '危及，损害（安全/质量/声誉）',
          collocation: 'compromise data security / compromise editorial independence',
          exposureSentence: {
            id: 'compromise-v-endanger-exp',
            en: 'Reusing weak passwords can seriously compromise hospital patient files.',
            zh: '重复使用弱密码会严重危及医院患者档案的安全。',
            cue: 'weak passwords + seriously ___ + patient files（危及/损害）',
          },
          nextDayTransferSentence: {
            id: 'compromise-v-endanger-d1',
            en: 'Rushing production schedules must never compromise bridge safety standards.',
            zh: '赶工期绝不能损害桥梁安全标准。',
            cue: 'Rushing schedules + never ___ + safety standards',
            expectedKeywords: ['损害', '危及', '破坏', '削弱', '降低'],
          },
          day7TransferSentence: {
            id: 'compromise-v-endanger-d7',
            en: 'Undisclosed sponsor ties compromised the credibility of the nutrition report.',
            zh: '未披露的赞助关系损害了这份营养报告的可信度。',
            cue: 'Undisclosed ties + ___ the credibility',
            expectedKeywords: ['损害', '危及', '破坏', '削弱'],
          },
        },
        {
          senseId: 'compromise:v:settle_middle',
          pos: 'v./n.',
          meaningZh: '妥协，让步，折中方案',
          collocation: 'reach a compromise / compromise on terms',
          exposureSentence: {
            id: 'compromise-v-settle-exp',
            en: 'Both unions and managers had to compromise to end the transit strike.',
            zh: '工会和管理层双方都不得不做出妥协以结束交通罢工。',
            cue: 'Both sides had to ___ to end the strike（双方让步）',
          },
          nextDayTransferSentence: {
            id: 'compromise-v-settle-d1',
            en: 'After weeks of deadlock, the negotiators finally arrived at a workable compromise.',
            zh: '经过数周僵局，谈判代表终于达成可行的折中方案。',
            cue: 'negotiators + arrived at a workable ___',
            expectedKeywords: ['妥协', '折中', '让步', '和解'],
          },
          day7TransferSentence: {
            id: 'compromise-v-settle-d7',
            en: 'Neither party was willing to compromise on core privacy protections.',
            zh: '双方都不愿在核心隐私保护条款上让步。',
            cue: 'Neither party was willing to ___ on',
            expectedKeywords: ['妥协', '让步', '折中'],
          },
        },
      ],
    },
    {
      word: 'reserve',
      wordId: 'w:reserve',
      senses: [
        {
          senseId: 'reserve:v:withhold_judgment',
          pos: 'v.',
          meaningZh: '保留（判断/权利）；暂不下结论',
          collocation: 'reserve judgment / reserve the right',
          exposureSentence: {
            id: 'reserve-v-exp',
            en: 'Careful scientists reserve judgment until independent labs replicate the data.',
            zh: '审慎的科学家在独立实验室复现数据前会保留判断。',
            cue: '___ judgment + until labs replicate（暂不下结论）',
          },
          nextDayTransferSentence: {
            id: 'reserve-v-d1',
            en: 'The reviewer chose to reserve final judgment until the full appendix was released.',
            zh: '评审者选择在完整附录发布前保留最终判断。',
            cue: '___ final judgment + until appendix released',
            expectedKeywords: ['保留', '暂缓', '留待', '暂不下'],
          },
          day7TransferSentence: {
            id: 'reserve-v-d7',
            en: 'Universities reserve the right to revoke credentials obtained through fraud.',
            zh: '高校保留撤销通过造假所获学历资格的权利。',
            cue: '___ the right to revoke',
            expectedKeywords: ['保留', '保有', '预留'],
          },
        },
        {
          senseId: 'reserve:n:stockpile',
          pos: 'n.',
          meaningZh: '储备量，储量；自然保护区',
          collocation: 'foreign exchange reserves / nature reserve',
          exposureSentence: {
            id: 'reserve-n-exp',
            en: 'Dry summers forced cities to draw heavily on underground water reserves.',
            zh: '干旱夏季迫使城市大量动用地下水储备。',
            cue: 'draw heavily on + underground water ___（储备）',
          },
          nextDayTransferSentence: {
            id: 'reserve-n-d1',
            en: 'The central bank expanded its gold reserves to cushion currency swings.',
            zh: '央行扩大黄金储备以缓冲汇率波动。',
            cue: 'central bank + expanded its gold ___',
            expectedKeywords: ['储备', '储量', '存量', '保护区'],
          },
          day7TransferSentence: {
            id: 'reserve-n-d7',
            en: 'Migratory birds rely on coastal wetland reserves along the eastern flyway.',
            zh: '候鸟依赖东部迁徙路线上的沿海湿地保护区。',
            cue: 'coastal wetland ___',
            expectedKeywords: ['保护区', '储备', '保留地'],
          },
        },
      ],
    },
    {
      word: 'harness',
      wordId: 'w:harness',
      senses: [
        {
          senseId: 'harness:v:utilize_power',
          pos: 'v.',
          meaningZh: '驾驭并利用（自然力/技术/潜力）',
          collocation: 'harness wind energy / harness new technology',
          exposureSentence: {
            id: 'harness-v-exp',
            en: 'Island towns are building turbines to harness steady ocean winds.',
            zh: '海岛城镇正在建造风机以驾驭利用稳定的海风。',
            cue: 'building turbines to ___ steady ocean winds（驯化并利用力量）',
          },
          nextDayTransferSentence: {
            id: 'harness-v-d1',
            en: 'Public hospitals hope to harness machine learning to flag early scan anomalies.',
            zh: '公立医院希望驾驭利用机器学习来标记早期影像异常。',
            cue: '___ machine learning to flag anomalies',
            expectedKeywords: ['利用', '驾驭', '开发', '运用', '发挥'],
          },
          day7TransferSentence: {
            id: 'harness-v-d7',
            en: 'Effective civic programs harness local volunteer energy rather than replacing it.',
            zh: '有效的社区项目会调动利用当地志愿者力量而非取而代之。',
            cue: '___ local volunteer energy',
            expectedKeywords: ['利用', '驾驭', '调动', '运用'],
          },
        },
        {
          senseId: 'harness:n:equipment',
          pos: 'n.',
          meaningZh: '安全背带；马具，挽具',
          collocation: 'a safety harness / climbing harness',
          exposureSentence: {
            id: 'harness-n-exp',
            en: 'Window cleaners must inspect every buckle on their safety harness before ascending.',
            zh: '擦窗工在升空前必须检查安全背带上的每一个卡扣。',
            cue: 'inspect every buckle on their safety ___（安全背带）',
          },
          nextDayTransferSentence: {
            id: 'harness-n-d1',
            en: 'The guide tightened the climbing harness around the beginner’s waist.',
            zh: '向导为初学者收紧了腰间的攀岩安全带。',
            cue: 'tightened the climbing ___ around the waist',
            expectedKeywords: ['安全带', '背带', '马具', '挽具'],
          },
          day7TransferSentence: {
            id: 'harness-n-d7',
            en: 'Museum curators displayed an antique leather harness once used on farm carts.',
            zh: '博物馆策展人展出了过去农车使用的古董皮马具。',
            cue: 'antique leather ___ + farm carts',
            expectedKeywords: ['马具', '挽具', '背带', '安全带'],
          },
        },
      ],
    },
    {
      word: 'yield',
      wordId: 'w:yield',
      senses: [
        {
          senseId: 'yield:v:produce',
          pos: 'v.',
          meaningZh: '产生（结果/数据/收益）；产出',
          collocation: 'yield reliable results / yield high returns',
          exposureSentence: {
            id: 'yield-v-prod-exp',
            en: 'Two years of field sampling yielded clear evidence of soil recovery.',
            zh: '两年的实地取样产出了土壤恢复的明确证据。',
            cue: 'field sampling + ___ clear evidence（产出/产生结果）',
          },
          nextDayTransferSentence: {
            id: 'yield-v-prod-d1',
            en: 'Better insulation rarely yields overnight savings, yet cuts winter bills steadily.',
            zh: '更好的隔热层很少立刻产生立竿见影的节省，但能稳步降低冬季账单。',
            cue: 'rarely ___ overnight savings',
            expectedKeywords: ['产生', '产出', '带来', '提供', '收益'],
          },
          day7TransferSentence: {
            id: 'yield-v-prod-d7',
            en: 'The pilot survey yielded far more detailed feedback than expected.',
            zh: '试调查产出的反馈比预期详尽得多。',
            cue: 'survey ___ detailed feedback',
            expectedKeywords: ['产生', '产出', '带来', '提供'],
          },
        },
        {
          senseId: 'yield:v:give_in',
          pos: 'v.',
          meaningZh: '屈服，让步（yield to）',
          collocation: 'yield to public pressure',
          exposureSentence: {
            id: 'yield-v-givein-exp',
            en: 'The agency refused to yield to lobbying from short-term lenders.',
            zh: '该机构拒绝向短期放贷机构的游说屈服。',
            cue: 'refused to ___ to lobbying（屈服/让步）',
          },
          nextDayTransferSentence: {
            id: 'yield-v-givein-d1',
            en: 'Under mounting scrutiny, the platform eventually yielded to calls for transparency.',
            zh: '在日益增大的审查压力下，平台最终向透明化呼声做出让步。',
            cue: 'eventually ___ to calls for transparency',
            expectedKeywords: ['屈服', '让步', '妥协', '服从'],
          },
          day7TransferSentence: {
            id: 'yield-v-givein-d7',
            en: 'Independent judges must not yield to passing political trends.',
            zh: '独立法官不应屈从于一时的政治风潮。',
            cue: 'must not ___ to political trends',
            expectedKeywords: ['屈服', '屈从', '让步'],
          },
        },
      ],
    },
    {
      word: 'address',
      wordId: 'w:address',
      senses: [
        {
          senseId: 'address:v:tackle_issue',
          pos: 'v.',
          meaningZh: '着手处理，应对，解决（问题/关切）',
          collocation: 'address the root cause / address public concerns',
          exposureSentence: {
            id: 'address-v-exp',
            en: 'Expanding commuter rail lines directly addresses morning highway congestion.',
            zh: '扩建通勤铁路线直接应对早高峰高速拥堵问题。',
            cue: 'rail lines + directly ___ + congestion（处理/解决）',
          },
          nextDayTransferSentence: {
            id: 'address-v-d1',
            en: 'The revised policy fails to address the shortage of rural pediatricians.',
            zh: '修订后的政策未能解决农村儿科医生短缺问题。',
            cue: 'policy fails to ___ the shortage',
            expectedKeywords: ['解决', '处理', '应对', '着手'],
          },
          day7TransferSentence: {
            id: 'address-v-d7',
            en: 'Early intervention can address learning gaps before they widen.',
            zh: '早期干预可以在学习差距扩大前加以应对解决。',
            cue: 'intervention can ___ learning gaps',
            expectedKeywords: ['解决', '处理', '应对'],
          },
        },
        {
          senseId: 'address:v:speak_to',
          pos: 'v.',
          meaningZh: '向……发表演说；称呼',
          collocation: 'address the conference / address the audience',
          exposureSentence: {
            id: 'address-speak-exp',
            en: 'The dean will address incoming graduates in the main auditorium tonight.',
            zh: '院长今晚将在主礼堂向新生发表讲话。',
            cue: 'dean will ___ incoming graduates in the auditorium（致辞/演说）',
          },
          nextDayTransferSentence: {
            id: 'address-speak-d1',
            en: 'Invited engineers addressed a packed hall on grid storage safety.',
            zh: '受邀工程师向满座听众发表了关于电网储能安全的演讲。',
            cue: 'engineers ___ a packed hall',
            expectedKeywords: ['演讲', '演说', '致辞', '讲话', '发言'],
          },
          day7TransferSentence: {
            id: 'address-speak-d7',
            en: 'In formal letters, applicants should address committee members by their full titles.',
            zh: '在正式信函中，申请人应以完整头衔称呼委员会成员。',
            cue: '___ members by their full titles',
            expectedKeywords: ['称呼', '演讲', '致辞'],
          },
        },
      ],
    },
    {
      word: 'table',
      wordId: 'w:table',
      senses: [
        {
          senseId: 'table:v:postpone',
          pos: 'v.',
          meaningZh: '搁置，推迟讨论（美式常见）',
          collocation: 'table a bill / table the proposal',
          exposureSentence: {
            id: 'table-v-exp',
            en: 'Facing fierce opposition, senators agreed to table the zoning bill indefinitely.',
            zh: '面对强烈反对，参议员们同意无限期搁置这项分区法案。',
            cue: 'Facing opposition + agreed to ___ the bill indefinitely（搁置）',
          },
          nextDayTransferSentence: {
            id: 'table-v-d1',
            en: 'Because cost estimates were incomplete, the board tabled the expansion plan until autumn.',
            zh: '由于成本估算不完整，董事会将扩建计划搁置至秋季。',
            cue: 'incomplete estimates + ___ the plan until autumn',
            expectedKeywords: ['搁置', '推迟', '暂缓', '延后'],
          },
          day7TransferSentence: {
            id: 'table-v-d7',
            en: 'Committee chairs voted to table the amendment rather than risk a split vote.',
            zh: '委员会主席投票搁置修正案，以免造成分裂表决。',
            cue: 'voted to ___ the amendment',
            expectedKeywords: ['搁置', '推迟', '暂缓'],
          },
        },
        {
          senseId: 'table:n:chart',
          pos: 'n.',
          meaningZh: '表格，数据一览表',
          collocation: 'summary table / conversion table',
          exposureSentence: {
            id: 'table-n-exp',
            en: 'Table 2 compares regional rainfall averages across three decades.',
            zh: '表 2 对比了三十年间各地区的平均降雨量。',
            cue: '___ 2 compares regional rainfall averages（数据表）',
          },
          nextDayTransferSentence: {
            id: 'table-n-d1',
            en: 'Readers can inspect the exact error margins in the appendix table.',
            zh: '读者可以在附录表格中查看精确误差范围。',
            cue: 'exact error margins in the appendix ___',
            expectedKeywords: ['表格', '表', '一览表'],
          },
          day7TransferSentence: {
            id: 'table-n-d7',
            en: 'Each row of the summary table lists one experimental condition.',
            zh: '汇总表的每一行列出一项实验条件。',
            cue: 'Each row of the summary ___',
            expectedKeywords: ['表格', '表'],
          },
        },
      ],
    },
    {
      word: 'court',
      wordId: 'w:court',
      senses: [
        {
          senseId: 'court:v:invite_risk',
          pos: 'v.',
          meaningZh: '招致（风险/争议）；刻意讨好，争取',
          collocation: 'court controversy / court disaster / court voters',
          exposureSentence: {
            id: 'court-v-exp',
            en: 'Cutting safety inspections to boost quarterly margins courts serious disaster.',
            zh: '为提高季度利润而削减安全检查无异于招致严重灾祸。',
            cue: 'Cutting inspections + ___ serious disaster（自找/招致）',
          },
          nextDayTransferSentence: {
            id: 'court-v-d1',
            en: 'By ignoring local consultation, the planner courted intense public backlash.',
            zh: '忽视地方咨询让规划方招致了强烈的公众反弹。',
            cue: 'ignoring consultation + ___ public backlash',
            expectedKeywords: ['招致', '引发', '自找', '讨好', '争取'],
          },
          day7TransferSentence: {
            id: 'court-v-d7',
            en: 'Regional airlines are aggressively courting business travelers with flexible fares.',
            zh: '区域航空公司正通过灵活票价积极争取商务旅客。',
            cue: 'aggressively ___ business travelers',
            expectedKeywords: ['争取', '讨好', '招揽', '招致'],
          },
        },
        {
          senseId: 'court:n:tribunal',
          pos: 'n.',
          meaningZh: '法院，法庭',
          collocation: 'supreme court / court ruling',
          exposureSentence: {
            id: 'court-n-exp',
            en: 'The appeals court overturned the lower ruling on procedural grounds.',
            zh: '上诉法院以程序理由推翻了下级裁决。',
            cue: 'appeals ___ overturned the ruling（法庭）',
          },
          nextDayTransferSentence: {
            id: 'court-n-d1',
            en: 'Both firms asked the commercial court to clarify the licensing contract.',
            zh: '两家公司均请求商事法庭澄清许可合同条款。',
            cue: 'asked the commercial ___ to clarify',
            expectedKeywords: ['法院', '法庭'],
          },
          day7TransferSentence: {
            id: 'court-n-d7',
            en: 'Witness testimony must be sworn under oath in open court.',
            zh: '证人证言必须在公开法庭宣誓作证。',
            cue: 'sworn under oath in open ___',
            expectedKeywords: ['法庭', '法院'],
          },
        },
      ],
    },
    {
      word: 'credit',
      wordId: 'w:credit',
      senses: [
        {
          senseId: 'credit:v:attribute_success',
          pos: 'v.',
          meaningZh: '把（功劳/成就）归功于（credit A with B）',
          collocation: 'credit someone with / take credit for',
          exposureSentence: {
            id: 'credit-v-exp',
            en: 'Historians credit the printing press with speeding up scientific exchange.',
            zh: '历史学家将科学交流的加速归功于印刷术。',
            cue: '___ the printing press with speeding up（归功于）',
          },
          nextDayTransferSentence: {
            id: 'credit-v-d1',
            en: 'Analysts credit stricter battery testing with halving recall rates this year.',
            zh: '分析师将今年召回率减半归功于更严格的电池检测。',
            cue: '___ stricter testing with halving recalls',
            expectedKeywords: ['归功', '功劳', '归于', '认可'],
          },
          day7TransferSentence: {
            id: 'credit-v-d7',
            en: 'Local clinics credit early screening with improving recovery rates.',
            zh: '地方诊所将康复率提高归功于早期筛查。',
            cue: '___ early screening with improving rates',
            expectedKeywords: ['归功', '归于', '功劳'],
          },
        },
        {
          senseId: 'credit:n:loan_trust',
          pos: 'n.',
          meaningZh: '信贷，赊账；信用，学分',
          collocation: 'access to credit / course credit',
          exposureSentence: {
            id: 'credit-n-exp',
            en: 'Tight bank lending left small workshops with little access to affordable credit.',
            zh: '银行收紧放贷使小作坊难以获得可负担的信贷。',
            cue: 'bank lending + access to affordable ___（信贷）',
          },
          nextDayTransferSentence: {
            id: 'credit-n-d1',
            en: 'When commercial credit dries up, even profitable suppliers struggle to pay wages.',
            zh: '当商业信贷枯竭时，连盈利供应商也难以发薪。',
            cue: 'commercial ___ dries up',
            expectedKeywords: ['信贷', '信用', '赊账', '贷款', '学分'],
          },
          day7TransferSentence: {
            id: 'credit-n-d7',
            en: 'Students earn three academic credits upon completing the laboratory seminar.',
            zh: '学生完成实验研讨课后可获得三个学分。',
            cue: 'earn three academic ___',
            expectedKeywords: ['学分', '信用', '信贷'],
          },
        },
      ],
    },
    {
      word: 'project',
      wordId: 'w:project',
      senses: [
        {
          senseId: 'project:v:forecast',
          pos: 'v.',
          meaningZh: '预测，推算（未来数值/趋势）',
          collocation: 'project steady growth / projected demand',
          exposureSentence: {
            id: 'project-v-exp',
            en: 'Demographers project a steady drop in working-age residents over the next decade.',
            zh: '人口学家预测未来十年劳动年龄人口将稳步下降。',
            cue: 'Demographers ___ a steady drop over the next decade（预测）',
          },
          nextDayTransferSentence: {
            id: 'project-v-d1',
            en: 'Grid operators project peak summer demand to rise by eight percent.',
            zh: '电网运营商预计夏季峰值需求将上升百分之八。',
            cue: 'operators ___ peak demand to rise',
            expectedKeywords: ['预测', '预计', '推算', '估算'],
          },
          day7TransferSentence: {
            id: 'project-v-d7',
            en: 'Revised budget models project narrower deficits once exports rebound.',
            zh: '修订后的预算模型预测出口反弹后赤字将收窄。',
            cue: 'models ___ narrower deficits',
            expectedKeywords: ['预测', '预计', '推算'],
          },
        },
        {
          senseId: 'project:n:undertaking',
          pos: 'n.',
          meaningZh: '项目，工程，课题',
          collocation: 'infrastructure project / research project',
          exposureSentence: {
            id: 'project-n-exp',
            en: 'The wetland restoration project took five winters to complete.',
            zh: '这项湿地修复工程历时五个冬季才完工。',
            cue: 'wetland restoration ___ took five winters（工程/项目）',
          },
          nextDayTransferSentence: {
            id: 'project-n-d1',
            en: 'Funding delays stalled the joint transit project for six months.',
            zh: '资金延迟使联合交通项目停滞了六个月。',
            cue: 'stalled the joint transit ___',
            expectedKeywords: ['项目', '工程', '课题', '计划'],
          },
          day7TransferSentence: {
            id: 'project-n-d7',
            en: 'Undergraduate teams presented their robotics projects at the spring showcase.',
            zh: '本科生团队在春季展示会上展示了机器人项目。',
            cue: 'presented their robotics ___',
            expectedKeywords: ['项目', '课题', '工程'],
          },
        },
      ],
    },
    {
      word: 'fashion',
      wordId: 'w:fashion',
      senses: [
        {
          senseId: 'fashion:n:manner',
          pos: 'n.',
          meaningZh: '方式，做法（in a ... fashion）',
          collocation: 'in a timely fashion / in a transparent fashion',
          exposureSentence: {
            id: 'fashion-n-exp',
            en: 'Public agencies must answer safety inquiries in a transparent fashion.',
            zh: '公共机构必须以透明的方式回应安全质询。',
            cue: 'in a transparent ___（以……的方式）',
          },
          nextDayTransferSentence: {
            id: 'fashion-n-d1',
            en: 'The software sorts incoming logs in a predictable, linear fashion.',
            zh: '该软件以可预测的线性方式对传入日志排序。',
            cue: 'in a predictable, linear ___',
            expectedKeywords: ['方式', '方法', '做法', '样式'],
          },
          day7TransferSentence: {
            id: 'fashion-n-d7',
            en: 'Emergency crews restored power in a remarkably orderly fashion.',
            zh: '抢修队伍以极为有序的方式恢复了供电。',
            cue: 'in a remarkably orderly ___',
            expectedKeywords: ['方式', '方法', '做法'],
          },
        },
        {
          senseId: 'fashion:v:shape_make',
          pos: 'v.',
          meaningZh: '塑造，打造，精心制作',
          collocation: 'fashion a compromise / fashion tools from',
          exposureSentence: {
            id: 'fashion-v-exp',
            en: 'Mediators worked overnight to fashion a workable trade agreement.',
            zh: '调解员连夜努力打造出一份可行的贸易协定。',
            cue: 'worked overnight to ___ an agreement（塑造/拟定）',
          },
          nextDayTransferSentence: {
            id: 'fashion-v-d1',
            en: 'From scattered field notes, she fashioned a coherent theory of migration.',
            zh: '她从零散田野笔记中构建出一套连贯的迁徙理论。',
            cue: 'From notes, she ___ a coherent theory',
            expectedKeywords: ['塑造', '打造', '制作', '构建'],
          },
          day7TransferSentence: {
            id: 'fashion-v-d7',
            en: 'Artisans still fashion durable baskets from dried river reeds.',
            zh: '工匠们仍用晒干的河芦苇编织耐用篮子。',
            cue: '___ durable baskets from reeds',
            expectedKeywords: ['制作', '打造', '塑造', '做成'],
          },
        },
      ],
    },
    {
      word: 'issue',
      wordId: 'w:issue',
      senses: [
        {
          senseId: 'issue:v:officially_publish',
          pos: 'v.',
          meaningZh: '正式发布，颁布，签发（警告/指令/许可）',
          collocation: 'issue a warning / issue guidelines',
          exposureSentence: {
            id: 'issue-v-exp',
            en: 'Regulators issued formal guidelines on labeling recycled packaging.',
            zh: '监管机构发布了关于再生包装标识的正式指南。',
            cue: 'Regulators ___ formal guidelines（官方发布/颁布）',
          },
          nextDayTransferSentence: {
            id: 'issue-v-d1',
            en: 'Weather offices issued a coastal gale alert three hours before landfall.',
            zh: '气象部门在登陆前三小时发布了沿海大风预警。',
            cue: 'Weather offices ___ a gale alert',
            expectedKeywords: ['发布', '颁布', '签发', '发出', '印发'],
          },
          day7TransferSentence: {
            id: 'issue-v-d7',
            en: 'The municipality issued green bonds to finance tram upgrades.',
            zh: '市政府发行绿色债券为有轨电车升级筹资。',
            cue: 'municipality ___ green bonds',
            expectedKeywords: ['发行', '发布', '签发', '颁布'],
          },
        },
        {
          senseId: 'issue:n:debate_topic',
          pos: 'n.',
          meaningZh: '核心议题，争论焦点；期刊期号',
          collocation: 'at issue / key policy issue',
          exposureSentence: {
            id: 'issue-n-exp',
            en: 'What is truly at issue is not software speed, but data ownership.',
            zh: '真正争论的焦点不是软件速度，而是数据所有权。',
            cue: 'truly at ___ is ...（争论焦点/议题）',
          },
          nextDayTransferSentence: {
            id: 'issue-n-d1',
            en: 'Water rights quickly became the defining issue of the regional summit.',
            zh: '水权迅速成为地区峰会的核心议题。',
            cue: 'became the defining ___ of the summit',
            expectedKeywords: ['议题', '问题', '焦点', '争论点'],
          },
          day7TransferSentence: {
            id: 'issue-n-d7',
            en: 'The October issue of the journal focuses entirely on urban acoustics.',
            zh: '该期刊十月号全部聚焦城市声学。',
            cue: 'October ___ of the journal',
            expectedKeywords: ['期', '期号', '期刊', '议题'],
          },
        },
      ],
    },
    {
      word: 'press',
      wordId: 'w:press',
      senses: [
        {
          senseId: 'press:v:urge_strongly',
          pos: 'v.',
          meaningZh: '强烈敦促，持续施压（press for）',
          collocation: 'press lawmakers for / press for reform',
          exposureSentence: {
            id: 'press-v-exp',
            en: 'Consumer groups continue to press regulators for clearer repair rules.',
            zh: '消费者团体继续敦促监管机构出台更清晰的维修规则。',
            cue: '___ regulators for clearer rules（敦促/施压）',
          },
          nextDayTransferSentence: {
            id: 'press-v-d1',
            en: 'Shareholders pressed executives to disclose regional supply risks.',
            zh: '股东敦促高管披露区域供应风险。',
            cue: '___ executives to disclose risks',
            expectedKeywords: ['敦促', '催促', '施压', '逼迫', '要求'],
          },
          day7TransferSentence: {
            id: 'press-v-d7',
            en: 'Nurses pressed for safer night-shift staffing ratios across district wards.',
            zh: '护士们强烈呼吁各区病房采用更安全的夜班配比。',
            cue: '___ for safer staffing ratios',
            expectedKeywords: ['敦促', '呼吁', '施压', '催促'],
          },
        },
        {
          senseId: 'press:n:news_media',
          pos: 'n.',
          meaningZh: '新闻界，报刊媒体；出版社',
          collocation: 'the free press / university press',
          exposureSentence: {
            id: 'press-n-exp',
            en: 'Investigative reporting by the local press exposed the billing errors.',
            zh: '当地新闻媒体的调查报道揭露了账单错误。',
            cue: 'reporting by the local ___（新闻界/媒体）',
          },
          nextDayTransferSentence: {
            id: 'press-n-d1',
            en: 'The press conference drew reporters from twelve trade publications.',
            zh: '新闻发布会吸引了十二家行业刊物的记者。',
            cue: '___ conference + reporters',
            expectedKeywords: ['新闻', '媒体', '报刊', '出版社'],
          },
          day7TransferSentence: {
            id: 'press-n-d7',
            en: 'Her monograph was released last spring by a university press.',
            zh: '她的专著于去年春天由一家大学出版社出版。',
            cue: 'released by a university ___',
            expectedKeywords: ['出版社', '新闻', '媒体'],
          },
        },
      ],
    },
    {
      word: 'observe',
      wordId: 'w:observe',
      senses: [
        {
          senseId: 'observe:v:comply_rule',
          pos: 'v.',
          meaningZh: '严格遵守（法规/规程/习俗）',
          collocation: 'observe safety rules / observe strict limits',
          exposureSentence: {
            id: 'observe-comply-exp',
            en: 'All participating clinics must observe strict patient confidentiality rules.',
            zh: '所有参与诊所都必须严格遵守患者保密规定。',
            cue: 'must ___ strict confidentiality rules（遵守）',
          },
          nextDayTransferSentence: {
            id: 'observe-comply-d1',
            en: 'Contractors who fail to observe emission ceilings face automatic fines.',
            zh: '未能遵守排放上限的承包商将面临自动罚款。',
            cue: 'fail to ___ emission ceilings + fines',
            expectedKeywords: ['遵守', '奉行', '遵循', '遵从'],
          },
          day7TransferSentence: {
            id: 'observe-comply-d7',
            en: 'Every laboratory member is trained to observe sterile handling protocols.',
            zh: '每位实验室成员都受过遵守无菌操作规程的培训。',
            cue: '___ sterile handling protocols',
            expectedKeywords: ['遵守', '遵循', '奉行'],
          },
        },
        {
          senseId: 'observe:v:watch_remark',
          pos: 'v.',
          meaningZh: '观察到；评论指出',
          collocation: 'observe a shift / as scholars observe',
          exposureSentence: {
            id: 'observe-watch-exp',
            en: 'Astronomers observed a faint ring of dust around the young star.',
            zh: '天文学家在这颗年轻恒星周围观察到一圈暗淡尘埃环。',
            cue: 'Astronomers ___ a faint ring（观测/观察）',
          },
          nextDayTransferSentence: {
            id: 'observe-watch-d1',
            en: 'As several historians observe, rail networks reshaped rural market towns.',
            zh: '正如几位历史学家所指出的，铁路网重塑了乡村集镇。',
            cue: 'As historians ___, ...（评论/指出）',
            expectedKeywords: ['观察', '观测', '指出', '评论', '注意到'],
          },
          day7TransferSentence: {
            id: 'observe-watch-d7',
            en: 'Biologists observed marked behavioral changes after the reef cooled.',
            zh: '生物学家在珊瑚礁降温后观察到明显行为变化。',
            cue: 'Biologists ___ behavioral changes',
            expectedKeywords: ['观察', '观测', '注意到'],
          },
        },
      ],
    },
    {
      word: 'grant',
      wordId: 'w:grant',
      senses: [
        {
          senseId: 'grant:v:concede_point',
          pos: 'v.',
          meaningZh: '姑且承认（对方论点）；正式授予',
          collocation: 'granted that / grant a license',
          exposureSentence: {
            id: 'grant-v-exp',
            en: 'Even if we grant that initial costs are high, maintenance soon drops.',
            zh: '即便我们姑且承认初期成本偏高，维护费用很快就会下降。',
            cue: 'Even if we ___ that ...（退一步承认）',
          },
          nextDayTransferSentence: {
            id: 'grant-v-d1',
            en: 'Opponents grant that the bridge eases traffic, yet question its noise impact.',
            zh: '反对者承认这座桥缓解了交通，但质疑其噪音影响。',
            cue: 'Opponents ___ that ..., yet question',
            expectedKeywords: ['承认', '姑且', '同意', '授予'],
          },
          day7TransferSentence: {
            id: 'grant-v-d7',
            en: 'The patent office granted protection for the new ceramic filter.',
            zh: '专利局授予了这种新型陶瓷滤芯专利保护。',
            cue: 'patent office ___ protection',
            expectedKeywords: ['授予', '批准', '给予', '承认'],
          },
        },
        {
          senseId: 'grant:n:research_funding',
          pos: 'n.',
          meaningZh: '（政府/科研）拨款，资助金',
          collocation: 'federal grant / research grant',
          exposureSentence: {
            id: 'grant-n-exp',
            en: 'The laboratory won a three-year public grant to test desalination membranes.',
            zh: '该实验室获得了为期三年的公共拨款用于测试淡化膜。',
            cue: 'won a three-year public ___（科研拨款）',
          },
          nextDayTransferSentence: {
            id: 'grant-n-d1',
            en: 'Small museums depend heavily on municipal grants to digitize archives.',
            zh: '小型博物馆高度依赖市政拨款来数字化馆藏档案。',
            cue: 'depend on municipal ___ to digitize',
            expectedKeywords: ['拨款', '资助', '补助', '经费'],
          },
          day7TransferSentence: {
            id: 'grant-n-d7',
            en: 'A competitive training grant covered tuition for twelve graduate fellows.',
            zh: '一项竞争性培养资助金支付了十二名研究生的学费。',
            cue: 'training ___ covered tuition',
            expectedKeywords: ['拨款', '资助', '补助', '助学金'],
          },
        },
      ],
    },
    {
      word: 'ground',
      wordId: 'w:ground',
      senses: [
        {
          senseId: 'ground:n:basis_reason',
          pos: 'n.',
          meaningZh: '理由，依据（常用复数 grounds）',
          collocation: 'on the grounds that / solid grounds for',
          exposureSentence: {
            id: 'ground-basis-exp',
            en: 'The court dismissed the appeal on the grounds that no new facts appeared.',
            zh: '法院以未出现新事实为由驳回了上诉。',
            cue: 'on the ___ that + no new facts（理由/根据）',
          },
          nextDayTransferSentence: {
            id: 'ground-basis-d1',
            en: 'Reviewers found no empirical grounds for rejecting the baseline hypothesis.',
            zh: '评审人未发现拒绝基准假设的实证依据。',
            cue: 'no empirical ___ for rejecting',
            expectedKeywords: ['理由', '依据', '根据', '基础'],
          },
          day7TransferSentence: {
            id: 'ground-basis-d7',
            en: 'There are strong grounds to doubt forecasts built on a single winter.',
            zh: '有充分理由怀疑仅基于单个冬季所作的预测。',
            cue: 'strong ___ to doubt forecasts',
            expectedKeywords: ['理由', '依据', '根据'],
          },
        },
        {
          senseId: 'ground:v:base_or_halt',
          pos: 'v.',
          meaningZh: '以……为基础；使（飞机）停飞',
          collocation: 'grounded in data / ground flights',
          exposureSentence: {
            id: 'ground-v-exp',
            en: 'Effective classroom advice should be grounded in longitudinal observation.',
            zh: '有效的课堂建议应当扎根于长期追踪观察。',
            cue: 'be ___ in longitudinal observation（基于/扎根于）',
          },
          nextDayTransferSentence: {
            id: 'ground-v-d1',
            en: 'Volcanic ash clouds grounded regional flights across three airports.',
            zh: '火山灰云导致三个机场的区域航班停飞。',
            cue: 'ash clouds ___ regional flights',
            expectedKeywords: ['停飞', '搁浅', '基于', '建立在'],
          },
          day7TransferSentence: {
            id: 'ground-v-d7',
            en: 'Her legal argument is firmly grounded in constitutional precedent.',
            zh: '她的法律论证牢牢立足于宪法先例。',
            cue: 'firmly ___ in precedent',
            expectedKeywords: ['基于', '立足', '依据', '建立在'],
          },
        },
      ],
    },
    {
      word: 'interest',
      wordId: 'w:interest',
      senses: [
        {
          senseId: 'interest:n:stake_benefit',
          pos: 'n.',
          meaningZh: '利益，权益；利益集团（vested interests）',
          collocation: 'vested interests / in the public interest',
          exposureSentence: {
            id: 'interest-stake-exp',
            en: 'Zoning changes met stiff opposition from powerful vested interests.',
            zh: '分区规划调整遭到了强大既得利益集团的顽强反对。',
            cue: 'powerful vested ___（利益/利益集团）',
          },
          nextDayTransferSentence: {
            id: 'interest-stake-d1',
            en: 'Regulators must act in the long-term interest of ordinary depositors.',
            zh: '监管者必须为普通储户的长远利益行事。',
            cue: 'in the long-term ___ of depositors',
            expectedKeywords: ['利益', '权益', '好处', '利害'],
          },
          day7TransferSentence: {
            id: 'interest-stake-d7',
            en: 'Board members must declare any financial interest in bidding suppliers.',
            zh: '董事会成员必须申报在竞标供应商中的任何经济权益。',
            cue: 'financial ___ in suppliers',
            expectedKeywords: ['利益', '权益', '股权', '利息'],
          },
        },
        {
          senseId: 'interest:n:borrowing_rate',
          pos: 'n.',
          meaningZh: '利息，利率',
          collocation: 'interest rates / pay interest on',
          exposureSentence: {
            id: 'interest-rate-exp',
            en: 'Rising interest rates cooled borrowing across residential housing markets.',
            zh: '利率上升冷却了住宅房地产市场的借贷需求。',
            cue: 'Rising ___ rates cooled borrowing（利息/利率）',
          },
          nextDayTransferSentence: {
            id: 'interest-rate-d1',
            en: 'Higher debt servicing costs mean more revenue goes simply to paying interest.',
            zh: '更高的偿债成本意味着更多财政收入仅用于支付利息。',
            cue: 'revenue goes to paying ___',
            expectedKeywords: ['利息', '利率'],
          },
          day7TransferSentence: {
            id: 'interest-rate-d7',
            en: 'Fixed-rate student loans shield borrowers from sudden jumps in interest.',
            zh: '固定利率助学贷款保护借款人免受利息骤升冲击。',
            cue: 'jumps in ___',
            expectedKeywords: ['利息', '利率'],
          },
        },
      ],
    },
    {
      word: 'provision',
      wordId: 'w:provision',
      senses: [
        {
          senseId: 'provision:n:legal_clause',
          pos: 'n.',
          meaningZh: '（法律/合同）条款，规定',
          collocation: 'a key provision of the law / sunset provision',
          exposureSentence: {
            id: 'provision-clause-exp',
            en: 'One provision of the privacy act requires deletion of unused location logs.',
            zh: '隐私法的一项条款要求删除未使用的位置日志。',
            cue: 'One ___ of the privacy act requires（法律条款）',
          },
          nextDayTransferSentence: {
            id: 'provision-clause-d1',
            en: 'Lawyers flagged a narrow provision in the lease that shifts repair bills to tenants.',
            zh: '律师指出租约中一项窄口径条款将维修账单转嫁给了租户。',
            cue: 'flagged a narrow ___ in the lease',
            expectedKeywords: ['条款', '规定', '条文'],
          },
          day7TransferSentence: {
            id: 'provision-clause-d7',
            en: 'Trade partners agreed to review the tariff provision every five years.',
            zh: '贸易伙伴同意每五年复审一次关税条款。',
            cue: 'review the tariff ___',
            expectedKeywords: ['条款', '规定', '条文'],
          },
        },
        {
          senseId: 'provision:n:supply_prep',
          pos: 'n.',
          meaningZh: '供应，提供；准备（复数：给养）',
          collocation: 'provision of healthcare / make provision for',
          exposureSentence: {
            id: 'provision-supply-exp',
            en: 'Local budgets struggled to maintain the provision of evening bus services.',
            zh: '地方预算难以维持夜间公交服务的供给。',
            cue: 'maintain the ___ of bus services（供应/提供）',
          },
          nextDayTransferSentence: {
            id: 'provision-supply-d1',
            en: 'Prudent firms make financial provision for unexpected equipment replacements.',
            zh: '审慎企业会为突发设备更换做好财务准备。',
            cue: 'make financial ___ for replacements',
            expectedKeywords: ['准备', '供应', '提供', '储备', '预留'],
          },
          day7TransferSentence: {
            id: 'provision-supply-d7',
            en: 'Expedition teams stored dried provisions in weatherproof metal crates.',
            zh: '科考队将干燥给养存放在防风雨金属箱中。',
            cue: 'stored dried ___ in crates',
            expectedKeywords: ['给养', '物资', '储备', '供应'],
          },
        },
      ],
    },
    {
      word: 'merit',
      wordId: 'w:merit',
      senses: [
        {
          senseId: 'merit:v:deserve_attention',
          pos: 'v.',
          meaningZh: '值得，应得（关注/讨论）',
          collocation: 'merit serious attention / merit closer study',
          exposureSentence: {
            id: 'merit-v-exp',
            en: 'Early warning signs of aquifer depletion merit immediate policy attention.',
            zh: '含水层枯竭的早期预警信号值得政策层面立即重视。',
            cue: 'warning signs ___ immediate attention（值得）',
          },
          nextDayTransferSentence: {
            id: 'merit-v-d1',
            en: 'The unexpected dip in regional literacy rates merits a careful audit.',
            zh: '地区识字率意外下滑值得进行细致审计。',
            cue: 'dip in rates ___ a careful audit',
            expectedKeywords: ['值得', '应得', '配得上'],
          },
          day7TransferSentence: {
            id: 'merit-v-d7',
            en: 'Several low-cost transit proposals merit pilot testing next spring.',
            zh: '若干低成本交通提案值得明年春季试点检验。',
            cue: 'proposals ___ pilot testing',
            expectedKeywords: ['值得', '应得'],
          },
        },
        {
          senseId: 'merit:n:virtue_value',
          pos: 'n.',
          meaningZh: '优点，价值，功绩（on its own merits）',
          collocation: 'relative merits / judge on its own merits',
          exposureSentence: {
            id: 'merit-n-exp',
            en: 'Each grant proposal should be judged strictly on its scientific merits.',
            zh: '每份经费申请都应严格依其科学价值评判。',
            cue: 'judged on its scientific ___（价值/优点）',
          },
          nextDayTransferSentence: {
            id: 'merit-n-d1',
            en: 'Engineers weighed the relative merits of steel frames versus timber.',
            zh: '工程师权衡了钢框架与木结构的相对优缺点。',
            cue: 'weighed the relative ___',
            expectedKeywords: ['优点', '价值', '长处', '功绩'],
          },
          day7TransferSentence: {
            id: 'merit-n-d7',
            en: 'Promotions were tied to transparent merit criteria rather than seniority alone.',
            zh: '晋升与透明的绩效标准挂钩，而非仅看资历。',
            cue: 'transparent ___ criteria',
            expectedKeywords: ['功绩', '绩效', '优点', '价值'],
          },
        },
      ],
    },
    {
      word: 'novel',
      wordId: 'w:novel',
      senses: [
        {
          senseId: 'novel:adj:original_new',
          pos: 'adj.',
          meaningZh: '新颖的，前所未有的，独创的',
          collocation: 'a novel approach / novel materials',
          exposureSentence: {
            id: 'novel-adj-exp',
            en: 'Chemists designed a novel catalyst that works at room temperature.',
            zh: '化学家设计出一种可在室温下工作的新型催化剂。',
            cue: 'designed a ___ catalyst（新颖的/新型的）',
          },
          nextDayTransferSentence: {
            id: 'novel-adj-d1',
            en: 'Urban designers proposed a novel method for cooling narrow alleys.',
            zh: '城市设计师提出了一种为窄巷降温的新颖方法。',
            cue: 'proposed a ___ method',
            expectedKeywords: ['新颖', '新型', '全新', '独创', '新奇'],
          },
          day7TransferSentence: {
            id: 'novel-adj-d7',
            en: 'Faced with novel cyber threats, banks updated authentication standards.',
            zh: '面对新型网络威胁，银行更新了认证标准。',
            cue: '___ cyber threats',
            expectedKeywords: ['新颖', '新型', '全新', '新奇'],
          },
        },
        {
          senseId: 'novel:n:fiction_book',
          pos: 'n.',
          meaningZh: '长篇小说',
          collocation: 'historical novel / debut novel',
          exposureSentence: {
            id: 'novel-n-exp',
            en: 'Her debut novel traces three generations of dockworkers in a port town.',
            zh: '她的处女作长篇小说追溯了一个港口小镇三代谢码头工人的故事。',
            cue: 'debut ___ traces three generations（小说）',
          },
          nextDayTransferSentence: {
            id: 'novel-n-d1',
            en: 'Book clubs discussed how the translated novel preserves regional idioms.',
            zh: '读书会讨论了这部译本小说如何保留方言习语。',
            cue: 'translated ___ preserves idioms',
            expectedKeywords: ['小说', '长篇'],
          },
          day7TransferSentence: {
            id: 'novel-n-d7',
            en: 'Library lending data showed strong demand for nineteenth-century novels.',
            zh: '图书馆借阅数据显示十九世纪小说需求旺盛。',
            cue: 'nineteenth-century ___',
            expectedKeywords: ['小说', '长篇'],
          },
        },
      ],
    },
    {
      word: 'policy',
      wordId: 'w:policy',
      senses: [
        {
          senseId: 'policy:n:insurance_contract',
          pos: 'n.',
          meaningZh: '保险单（insurance policy）',
          collocation: 'insurance policy / policy holder',
          exposureSentence: {
            id: 'policy-ins-exp',
            en: 'Many homeowners realized too late that their policy excluded coastal flooding.',
            zh: '许多房主发现自家保单不承保沿海洪灾时，已经太迟了。',
            cue: 'homeowners + their ___ excluded flooding（保单）',
          },
          nextDayTransferSentence: {
            id: 'policy-ins-d1',
            en: 'Under the new travel policy, delayed luggage claims are settled automatically.',
            zh: '根据新旅行保险单，行李延误的理赔将自动结算。',
            cue: 'travel ___ + luggage claims settled',
            expectedKeywords: ['保单', '保险单', '保险'],
          },
          day7TransferSentence: {
            id: 'policy-ins-d7',
            en: 'Check whether your policy covers damage caused by storms.',
            zh: '查一下你的保单是否承保风暴造成的损失。',
            cue: 'your ___ covers damage',
            expectedKeywords: ['保单', '保险单', '保险'],
          },
        },
        {
          senseId: 'policy:n:public_guideline',
          pos: 'n.',
          meaningZh: '政策，方针，规章',
          collocation: 'monetary policy / public policy',
          exposureSentence: {
            id: 'policy-pub-exp',
            en: 'Consistent energy policy gives manufacturers confidence to invest in clean kilns.',
            zh: '连贯的能源政策让制造商有信心投资清洁窑炉。',
            cue: 'Consistent energy ___（政策/方针）',
          },
          nextDayTransferSentence: {
            id: 'policy-pub-d1',
            en: 'Universities updated their data-retention policy to align with national rules.',
            zh: '高校更新了数据留存政策以与国家规定对齐。',
            cue: 'data-retention ___',
            expectedKeywords: ['政策', '方针', '规章', '策略'],
          },
          day7TransferSentence: {
            id: 'policy-pub-d7',
            en: 'Analysts debated whether fiscal policy alone could revive regional hiring.',
            zh: '分析师争论仅靠财政政策能否重振地区招聘。',
            cue: 'fiscal ___',
            expectedKeywords: ['政策', '方针'],
          },
        },
      ],
    },
  ];

  // Build indexed lookup maps for SENSE_BANK
  const SENSE_BANK = {};
  const SENSE_BY_ID = {};
  for (const entry of SENSE_BANK_LIST) {
    const norm = entry.word.toLowerCase();
    SENSE_BANK[norm] = {
      word: entry.word,
      wordId: entry.wordId,
      senses: entry.senses.map(s => ({
        ...s,
        word: entry.word,
        wordId: entry.wordId,
        exposureSentence: s.exposureSentence ? { sentenceSource: 'sense_bank', isUnseenTransfer: false, ...s.exposureSentence } : s.exposureSentence,
        nextDayTransferSentence: s.nextDayTransferSentence ? { sentenceSource: 'sense_bank', isUnseenTransfer: true, ...s.nextDayTransferSentence } : s.nextDayTransferSentence,
        day7TransferSentence: s.day7TransferSentence ? { sentenceSource: 'sense_bank', isUnseenTransfer: true, ...s.day7TransferSentence } : s.day7TransferSentence,
      })),
    };
    for (const s of SENSE_BANK[norm].senses) {
      SENSE_BY_ID[s.senseId] = s;
    }
  }

  const OUTCOME_LABELS = Object.freeze({
    firstTryHit: '首答想对',
    firstTryMiss: '首答失误',
    hinted: '提示后想起',
    skipped: '已跳过',
    untested: '未测',
    pending_review: '待核',
  });

  const EN_STOPWORDS = new Set([
    'the', 'a', 'an', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'from', 'with', 'about', 'into', 'over', 'after',
    'under', 'between', 'through', 'during', 'before', 'without', 'within', 'along', 'across', 'behind', 'beyond',
    'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
    'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must',
    'it', 'its', 'they', 'them', 'their', 'theirs', 'he', 'him', 'his', 'she', 'her', 'hers', 'we', 'us', 'our', 'you', 'your', 'i', 'me', 'my',
    'this', 'that', 'these', 'those', 'who', 'whom', 'whose', 'which', 'what', 'where', 'when', 'why', 'how',
    'and', 'or', 'but', 'nor', 'so', 'yet', 'as', 'if', 'than', 'then', 'while', 'because', 'though', 'although', 'since', 'until', 'unless',
    'not', 'no', 'very', 'more', 'most', 'some', 'any', 'each', 'every', 'all', 'both', 'few', 'many', 'much', 'such', 'own', 'same', 'also', 'just', 'only',
    'there', 'here', 'one', 'two', 'three', 'first', 'second', 'other', 'another', 'make', 'made', 'take', 'took', 'get', 'got', 'give', 'gave',
  ]);

  const ZH_STOP_TOKENS = new Set([
    '某人', '某事', '做某事', '事情', '东西', '方面', '某种', '自己', '这个', '那个', '可以', '进行', '发生', '出现',
    '成为', '表示', '用来', '一种', '一个', '一些', '一般', '通常', '常用', '次常用', '正式', '口语', '尤指', '用于',
    '指人', '指物', '事物', '具有', '带有', '处于', '关于', '对于', '作为', '或者', '以及', '但是', '不过', '非常',
  ]);

  const DECK_ARRAY_CACHE = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function normWord(word) {
    return String(word || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function normSentenceKey(text) {
    return String(text || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function buildDeckArrayMaps(arr) {
    if (DECK_ARRAY_CACHE && DECK_ARRAY_CACHE.has(arr)) return DECK_ARRAY_CACHE.get(arr);
    const byId = new Map();
    const byWord = new Map();
    for (const w of arr) {
      if (!w || typeof w !== 'object') continue;
      if (w.id != null) byId.set(String(w.id), w);
      const wn = normWord(w.word || '');
      if (wn) {
        if (!byWord.has(wn)) byWord.set(wn, w);
        if (!byId.has(`w:${wn}`)) byId.set(`w:${wn}`, w);
      }
    }
    const maps = { byId, byWord };
    if (DECK_ARRAY_CACHE) DECK_ARRAY_CACHE.set(arr, maps);
    return maps;
  }

  function normalizeLookupOpts(deckIndexOrOpts) {
    if (!deckIndexOrOpts) return {};
    if (typeof deckIndexOrOpts === 'function') return { wordLookup: deckIndexOrOpts };
    if (deckIndexOrOpts instanceof Map || Array.isArray(deckIndexOrOpts)) return { deckIndex: deckIndexOrOpts };
    if (typeof deckIndexOrOpts === 'object' && Array.isArray(deckIndexOrOpts.words) && !('deckIndex' in deckIndexOrOpts) && !('wordLookup' in deckIndexOrOpts) && !('customSentenceEn' in deckIndexOrOpts)) {
      return { deckIndex: deckIndexOrOpts.words };
    }
    return typeof deckIndexOrOpts === 'object' ? deckIndexOrOpts : {};
  }

  function lookupWordObject(rawKey, opts = {}) {
    const keyStr = String(rawKey || '').trim();
    if (!keyStr) return null;
    const stripped = keyStr.startsWith('w:') ? keyStr.slice(2) : keyStr;
    const lowerStripped = normWord(stripped);
    const tryLookupFn = fn => {
      if (typeof fn !== 'function') return null;
      return fn(keyStr) || (stripped !== keyStr ? fn(stripped) : null) || (lowerStripped ? fn(`w:${lowerStripped}`) : null) || null;
    };
    const fromFn = tryLookupFn(opts.wordLookup);
    if (fromFn && typeof fromFn === 'object') return fromFn;

    const searchIndex = idx => {
      if (!idx) return null;
      if (typeof idx === 'function') return tryLookupFn(idx);
      if (idx instanceof Map) {
        return idx.get(keyStr) || idx.get(stripped) || idx.get(lowerStripped) || idx.get(`w:${lowerStripped}`) || null;
      }
      if (Array.isArray(idx)) {
        const maps = buildDeckArrayMaps(idx);
        return maps.byId.get(keyStr) || maps.byId.get(`w:${lowerStripped}`) || maps.byWord.get(lowerStripped) || null;
      }
      if (typeof idx === 'object') {
        if (Array.isArray(idx.words)) {
          const hit = searchIndex(idx.words);
          if (hit) return hit;
        }
        if (idx.byId instanceof Map || idx.byWord instanceof Map) {
          const hit = idx.byId?.get(keyStr) || idx.byId?.get(`w:${lowerStripped}`) || idx.byWord?.get(lowerStripped);
          if (hit) return hit;
        }
        if (idx[keyStr] && typeof idx[keyStr] === 'object') return idx[keyStr];
        if (idx[lowerStripped] && typeof idx[lowerStripped] === 'object') return idx[lowerStripped];
        if (idx[`w:${lowerStripped}`] && typeof idx[`w:${lowerStripped}`] === 'object') return idx[`w:${lowerStripped}`];
      }
      return null;
    };

    const fromDeckOpt = searchIndex(opts.deckIndex || opts.deck || opts.words);
    if (fromDeckOpt && typeof fromDeckOpt === 'object') return fromDeckOpt;

    if (Array.isArray(opts.personalWords)) {
      const fromPersonal = searchIndex(opts.personalWords);
      if (fromPersonal && typeof fromPersonal === 'object') return fromPersonal;
    }

    const gDeck = typeof globalThis !== 'undefined' ? globalThis.studyDeck : null;
    if (gDeck && Array.isArray(gDeck.words)) {
      const hit = searchIndex(gDeck.words);
      if (hit && typeof hit === 'object') return hit;
    }
    return null;
  }

  function extractChineseKeywords(meaningZh, extraTexts = []) {
    const rawList = [meaningZh, ...(Array.isArray(extraTexts) ? extraTexts : [])];
    const tokens = [];
    const seen = new Set();
    const pushTok = t => {
      const s = String(t || '').trim();
      if (!s || s.length < 2 || s.length > 10) return;
      if (ZH_STOP_TOKENS.has(s)) return;
      if (!/[\u4e00-\u9fff]{2,}/.test(s)) return;
      if (seen.has(s)) return;
      seen.add(s);
      tokens.push(s);
    };

    for (const raw of rawList) {
      if (typeof raw !== 'string' || !raw.trim()) continue;
      // Remove editorial bracket notes and POS prefixes
      let cleaned = raw
        .replace(/【[^】]*】/g, ' ')
        .replace(/[（(][^）)]*[）)]/g, ' ')
        .replace(/\b(?:n|v|vt|vi|adj|adv|prep|conj|pron|int|aux|num|art|pl)\./gi, ' ')
        .replace(/……|\.\.\.|…/g, ' ');
      const parts = cleaned.split(/[；;，,、。/／|｜\s：:]+/);
      for (let part of parts) {
        part = part.replace(/^[^\u4e00-\u9fff]+|[^\u4e00-\u9fff]+$/g, '');
        if (!part) continue;
        // Strip leading/trailing grammatical particles
        const trimmed = part
          .replace(/^(?:使|为|把|被|向|对|与|和|以|在|从|由|给|让|变得|感到|显得|处于|作为|做)+/, '')
          .replace(/(?:的|地|得|了|着|过|某人|某事|的人|的事|之物|行为|状态)$/, '');
        if (trimmed.length >= 2 && trimmed.length <= 6) pushTok(trimmed);
        if (part.length >= 2 && part.length <= 6 && part !== trimmed) pushTok(part);
        // For longer descriptive glosses like "证明是正当的" or "外交上的策略", extract core 2-4 char chunks
        const corePieces = trimmed.split(/(?:的|地|得|是|与|和|或|及|并|而|于|为|成|作|某人|某事)/).filter(Boolean);
        for (const cp of corePieces) {
          if (cp.length >= 2 && cp.length <= 6) pushTok(cp);
          else if (cp.length > 6) {
            pushTok(cp.slice(0, 2));
            pushTok(cp.slice(-2));
          }
        }
        // For 4-char Chinese compounds (e.g. 毕业论文, 外科手术, 意识形态), keep head/tail 2-char morphemes too when natural
        if (trimmed.length === 4 && /^[\u4e00-\u9fff]{4}$/.test(trimmed)) {
          const tail2 = trimmed.slice(2);
          if (!ZH_STOP_TOKENS.has(tail2)) pushTok(tail2);
        }
      }
    }
    return tokens.slice(0, 16);
  }

  function buildWordInflectionSet(word) {
    const base = normWord(word);
    const set = new Set();
    if (!base) return set;
    set.add(base);
    if (base === 'foresee') { set.add('foresaw'); set.add('foreseen'); }
    if (!/^[a-z]+$/.test(base)) return set;
    set.add(`${base}s`);
    set.add(`${base}es`);
    set.add(`${base}ed`);
    set.add(`${base}d`);
    set.add(`${base}ing`);
    set.add(`${base}er`);
    set.add(`${base}est`);
    if (base.endsWith('e') && base.length > 2) {
      const noE = base.slice(0, -1);
      set.add(`${noE}ing`);
      set.add(`${noE}ed`);
      set.add(`${noE}er`);
      set.add(`${noE}est`);
    }
    if (base.endsWith('y') && base.length > 2 && !/[aeiou]y$/.test(base)) {
      const noY = base.slice(0, -1);
      set.add(`${noY}ies`);
      set.add(`${noY}ied`);
      set.add(`${noY}ier`);
      set.add(`${noY}iest`);
    }
    // CVC consonant doubling (e.g., stop -> stopped/stopping, regret -> regretted)
    if (base.length >= 3 && /[aeiou][bcdfghlmnprstvz]$/.test(base) && !/[aeiou]{2}[bcdfghlmnprstvz]$/.test(base)) {
      const last = base[base.length - 1];
      set.add(`${base}${last}ed`);
      set.add(`${base}${last}ing`);
      set.add(`${base}${last}er`);
      set.add(`${base}${last}est`);
    }
    return set;
  }

  function extractEnglishClueTokens(sentenceEn, targetWord, cueExplain = '') {
    const targetForms = buildWordInflectionSet(targetWord);
    const out = [];
    const seen = new Set();
    const pushEn = tok => {
      const w = String(tok || '').toLowerCase();
      if (!w || w.length < 3) return;
      if (EN_STOPWORDS.has(w) || targetForms.has(w)) return;
      if (seen.has(w)) return;
      seen.add(w);
      out.push(w);
    };

    // 1. Explicit English words from curated cue explanation first
    const cueWords = String(cueExplain || '').toLowerCase().match(/[a-z]{3,}/g) || [];
    for (const cw of cueWords) pushEn(cw);

    // 2. Local context window around target word in the English sentence
    const rawWords = String(sentenceEn || '').match(/[A-Za-z]+/g) || [];
    const lowerWords = rawWords.map(w => w.toLowerCase());
    let targetIdx = lowerWords.findIndex(w => targetForms.has(w));
    if (targetIdx < 0 && targetWord) {
      const stem = normWord(targetWord).slice(0, Math.max(4, normWord(targetWord).length - 2));
      if (stem.length >= 4) targetIdx = lowerWords.findIndex(w => w.startsWith(stem));
    }
    if (targetIdx >= 0) {
      const lo = Math.max(0, targetIdx - 4);
      const hi = Math.min(lowerWords.length - 1, targetIdx + 4);
      for (let i = lo; i <= hi; i++) {
        if (i !== targetIdx) pushEn(lowerWords[i]);
      }
    }
    // 3. Remaining content words in the sentence as broader context clues
    for (const w of lowerWords) pushEn(w);
    return out.slice(0, 12);
  }

  function buildNonSpoilingContextHint(sentenceEn, targetWord, pos = '', collocation = '') {
    const cleanPos = String(pos || '').trim();
    const sent = String(sentenceEn || '').trim();
    const targetForms = buildWordInflectionSet(targetWord);
    const parts = [];
    if (cleanPos) parts.push(`词性提示：${cleanPos}`);

    if (sent) {
      const tokens = sent.split(/\s+/).filter(Boolean);
      const normTok = t => t.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
      let idx = tokens.findIndex(t => targetForms.has(normTok(t)));
      if (idx < 0 && targetWord) {
        const stem = normWord(targetWord).slice(0, Math.max(4, normWord(targetWord).length - 2));
        if (stem.length >= 4) idx = tokens.findIndex(t => normTok(t).startsWith(stem));
      }
      if (idx >= 0) {
        const start = Math.max(0, idx - 3);
        const end = Math.min(tokens.length, idx + 4);
        const win = tokens.slice(start, end).map((tok, offset) => (start + offset === idx ? '___' : tok)).join(' ');
        parts.push(`关注语境窗口：「${win}」`);
      } else {
        const clues = extractEnglishClueTokens(sent, targetWord, '').slice(0, 4);
        if (clues.length) parts.push(`关注句中信号词：${clues.join(' / ')}`);
      }
    }
    const cleanCol = String(collocation || '').trim();
    if (cleanCol && /^[A-Za-z0-9\s'/-]+$/.test(cleanCol)) {
      const maskedCol = maskWordInSentence(cleanCol, targetWord);
      if (maskedCol && maskedCol !== cleanCol) parts.push(`常见搭配槽位：${maskedCol}`);
    }
    if (!parts.length) {
      parts.push(`结合「${String(targetWord || '目标词').trim()}」前后主语/动词/修饰语关系推断具体词义。`);
    }
    return parts.join(' ｜ ');
  }

  function isFullEnglishSentence(text) {
    const s = String(text || '').trim();
    if (!s || !/[A-Za-z]/.test(s)) return false;
    const words = s.match(/[A-Za-z]+/g) || [];
    return words.length >= 5 || /[.?!]["']?$/.test(s);
  }

  function beijingYmd(nowMs = Date.now()) {
    const ms = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    const d = new Date(ms + BEIJING_UTC_OFFSET_MS);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }

  function fsrsDay(nowMs = Date.now()) {
    return Math.floor((Number(nowMs || 0) + FSRS_BOUNDARY_MS) / DAY_MS);
  }

  function ymdToFsrsDay(ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
    if (!m) return null;
    const noonBeijing = Date.parse(`${m[1]}-${m[2]}-${m[3]}T12:00:00+08:00`);
    return Number.isFinite(noonBeijing) ? fsrsDay(noonBeijing) : null;
  }

  function shiftYmd(ymd, deltaDays) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
    if (!m) return '';
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Math.trunc(Number(deltaDays) || 0)));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }

  function resolveRatingSchemaVersion(event) {
    if (!event || typeof event !== 'object') return 1;
    if (event.ratingSchemaVersion != null && Number.isFinite(Number(event.ratingSchemaVersion))) {
      return Number(event.ratingSchemaVersion) >= 2 ? 2 : 1;
    }
    const mode = String(event.mode || '');
    const isV430Flip = event.cap === 'recall' && (mode === 'card_flip' || mode === 'card_flip_recall' || mode === 'card_listen_recall');
    if (isV430Flip && Number(event.t || 0) >= V430_RATING_SCHEMA_CUTOFF_MS) return 2;
    return 1;
  }

  function makeMetricBucket(label, numerator, denominator, extra = {}) {
    const num = Math.max(0, Math.trunc(Number(numerator) || 0));
    const den = Math.max(0, Math.trunc(Number(denominator) || 0));
    const rate = den > 0 ? Math.round((num / den) * 1000) / 1000 : null;
    const percent = den > 0 ? Math.round((num / den) * 1000) / 10 : null;
    const display = den > 0 ? `${percent.toFixed(1)}% (${num}/${den})` : ZERO_SAMPLE_TEXT;
    return {
      label,
      numerator: num,
      denominator: den,
      rate,
      percent,
      display,
      pendingCount: Math.max(0, Math.trunc(Number(extra.pendingCount) || 0)),
      untestedCount: Math.max(0, Math.trunc(Number(extra.untestedCount) || 0)),
      ...extra,
    };
  }

  function resolveWindowRange(options = {}) {
    const exactDay = options.day != null ? Number(options.day) : null;
    let startDay = options.startDay != null ? Number(options.startDay) : null;
    let endDay = options.endDay != null ? Number(options.endDay) : null;
    const wdRaw = options.windowDays;
    if (exactDay == null && wdRaw != null && wdRaw !== 'all' && wdRaw !== '') {
      const wd = Math.max(1, Math.trunc(Number(wdRaw) || 0));
      if (wd > 0) {
        const anchorEnd = endDay != null ? endDay : (fsrsDay(Number.isFinite(Number(options.nowMs)) ? Number(options.nowMs) : Date.now()) + 1);
        if (endDay == null) endDay = anchorEnd;
        if (startDay == null) startDay = anchorEnd - wd;
      }
    }
    const matchesDay = d => {
      if (exactDay != null && d !== exactDay) return false;
      if (startDay != null && (d == null || d < startDay)) return false;
      if (endDay != null && (d == null || d >= endDay)) return false;
      return true;
    };
    return { exactDay, startDay, endDay, matchesDay };
  }

  function analyzeFourGradeMetrics(events = [], opts = {}) {
    const list = Array.isArray(events) ? events : [];
    const options = opts && typeof opts === 'object' ? opts : {};
    const windowLabel = typeof options.windowLabel === 'string' ? options.windowLabel.trim() : '';
    const winRange = resolveWindowRange(options);

    // Exclude unresolved suspected duplicate secondary IDs when SyncModel is available or explicitly supplied
    const excludeSet = new Set();
    if (options.excludeIds) {
      for (const id of options.excludeIds) excludeSet.add(String(id));
    }
    const suspected = Array.isArray(options.suspectedDuplicates)
      ? options.suspectedDuplicates
      : (typeof SyncModel !== 'undefined' && typeof SyncModel.detectVocabSuspectedDuplicates === 'function'
        ? SyncModel.detectVocabSuspectedDuplicates(list)
        : []);
    for (const item of suspected) {
      if (item && item.domain === 'vocab' && item.status !== 'confirmed_distinct' && item.secondaryId) {
        excludeSet.add(String(item.secondaryId));
      }
    }

    const filtered = [];
    for (const ev of list) {
      if (!ev || typeof ev !== 'object') continue;
      if (ev.id && excludeSet.has(String(ev.id))) continue;
      if (ev.cap === 'enqueue' || ev.cap === 'skip' || ev.cap === 'early_recheck' || ev.earlyRecheck || ev.mode === 'early_recheck') continue;
      if (ev.k === 'quiz' && typeof ev.id === 'string' && /^(?:imp|sprint|kaoyan|mark|note|ear):/.test(ev.id)) continue;
      const d = ev.day != null ? Number(ev.day) : (ev.t ? fsrsDay(ev.t) : null);
      if (!winRange.matchesDay(d)) continue;
      filtered.push({ ev, d });
    }

    const flipEvents = [];
    const flipWordSet = new Set();
    const reviewGradeDist = [0, 0, 0, 0];
    let reviewCount = 0;
    let relearnCount = 0;
    let relearnGte2 = 0;
    let newCount = 0;
    let v2ReviewCount = 0;
    let v2ReviewG2 = 0;
    let v2ReviewGte2 = 0;
    let v2ReviewGte3 = 0;
    let legacyReviewCount = 0;
    let legacyG2Count = 0;
    let legacyEventCount = 0;

    // Objective & mode-separated counters (post-reveal recognition NEVER counted as independent first-attempt!)
    // Legacy uncategorized pre-v4.2 quiz events are separated into legacyQuiz so objectiveFirstAttempt === sum(4 sub-buckets)!
    let objFirstHit = 0;
    let objFirstDen = 0;
    let objFirstPending = 0;
    let choiceHit = 0;
    let choiceDen = 0;
    let listenHit = 0;
    let listenDen = 0;
    let listenAudioUnrec = 0;
    let listenMeaningUnrec = 0;
    let spellHit = 0;
    let spellDen = 0;
    let spellSelfPractice = 0;
    let ctxHit = 0;
    let ctxDen = 0;
    let legacyQuizHit = 0;
    let legacyQuizDen = 0;
    let postRevealExcludedCount = 0;

    for (const { ev, d } of filtered) {
      const k = ev.k;
      const g = Number(ev.g);
      const ver = resolveRatingSchemaVersion(ev);
      if (k === 'new' || k === 'review' || k === 'relearn') {
        flipEvents.push({ ev, d, ver });
        if (ev.w != null) flipWordSet.add(String(ev.w));
        if (ver < 2) legacyEventCount++;
        if (ev.listenIssue === 'audio_unrecognized') listenAudioUnrec++;
        else if (ev.listenIssue === 'meaning_unrecalled') listenMeaningUnrec++;
        if (k === 'new') {
          newCount++;
        } else if (k === 'relearn') {
          relearnCount++;
          if (g >= 2) relearnGte2++;
        } else if (k === 'review') {
          reviewCount++;
          if (g >= 1 && g <= 4) reviewGradeDist[g - 1]++;
          if (ver >= 2) {
            v2ReviewCount++;
            if (g === 2) v2ReviewG2++;
            if (g >= 2) v2ReviewGte2++;
            if (g >= 3) v2ReviewGte3++;
          } else {
            legacyReviewCount++;
            if (g === 2) legacyG2Count++;
          }
        }
        continue;
      }

      if (k === 'quiz') {
        const mode = String(ev.mode || '');
        const sawFirst = Boolean(ev.sawAnswerFirst);
        const isPending = ev.grader === 'pending_ai';
        const isSelf = Boolean(ev.self || ev.grader === 'self');
        const gradable = isPending ? false : (typeof ev.gradable === 'boolean' ? ev.gradable : (!isSelf && (ev.grader === 'system' || ev.grader === 'ai' || !ev.grader)));
        const hit = Boolean(!ev.u && g >= 3);

        if (sawFirst) {
          postRevealExcludedCount++;
          continue;
        }
        if (isPending) {
          objFirstPending++;
          continue;
        }
        if (mode === 'spell_hw') {
          spellSelfPractice++;
          continue;
        }
        if (gradable) {
          if (mode === 'audio_word_choice' || mode === 'listen_meaning_choice') {
            objFirstDen++;
            if (hit) objFirstHit++;
            listenDen++;
            if (hit) listenHit++;
          } else if (mode === 'spell_cloze_kb' || mode.startsWith('spell')) {
            objFirstDen++;
            if (hit) objFirstHit++;
            spellDen++;
            if (hit) spellHit++;
          } else if (ev.cap === 'context' || ev.q != null || mode.includes('context') || mode.includes('synonym') || mode.includes('collocation')) {
            objFirstDen++;
            if (hit) objFirstHit++;
            ctxDen++;
            if (hit) ctxHit++;
          } else if (ev.cap === 'recognition' || mode.includes('choice') || mode.includes('polysemy')) {
            objFirstDen++;
            if (hit) objFirstHit++;
            choiceDen++;
            if (hit) choiceHit++;
          } else {
            // Pre-v4.2 legacy uncategorized quiz (no cap, no mode, no q): isolate cleanly so headline matches sub-buckets!
            legacyQuizDen++;
            if (hit) legacyQuizHit++;
          }
        }
      }
    }

    // Track same-day 1 -> 2 promotions (NEVER counted as next-day remembered!)
    const byDayWord = new Map();
    for (const item of flipEvents) {
      const key = `${item.d ?? 'x'}\0${item.ev.w}`;
      let arr = byDayWord.get(key);
      if (!arr) { arr = []; byDayWord.set(key, arr); }
      arr.push(item);
    }
    const promotedEntries = [];
    const promotedWordSet = new Set();
    for (const arr of byDayWord.values()) {
      arr.sort((a, b) => Number(a.ev.t || 0) - Number(b.ev.t || 0) || String(a.ev.id || '').localeCompare(String(b.ev.id || '')));
      let firstMiss = null;
      for (const item of arr) {
        const e = item.ev;
        const g = Number(e.g);
        if (g === 1 && !firstMiss) firstMiss = e;
        else if (g === 2 && firstMiss) {
          const wid = String(e.w);
          promotedWordSet.add(wid);
          promotedEntries.push({
            wordId: wid,
            day: item.d ?? e.day,
            ratingSchemaVersion: item.ver,
            firstMissAt: Number(firstMiss.t || 0),
            promotedAt: Number(e.t || 0),
            isNextDayMastered: false,
          });
          break;
        }
      }
    }
    const sameDayPromotedWords = [...promotedWordSet].sort();

    // Incorporate senseEvidence (nextDayVerify, day7Verify, contextSense, objectiveFirstAttempt) — strictly time-windowed!
    let d1Hit = 0;
    let d1Den = 0;
    let d1Pending = 0;
    let d1Untested = 0;
    let d1Skipped = 0;
    let d7Hit = 0;
    let d7Den = 0;
    let d7Pending = 0;
    let d7Untested = 0;
    let d7Skipped = 0;
    const senseMap = options.senseEvidence && typeof options.senseEvidence === 'object' ? options.senseEvidence : {};
    for (const entry of Object.values(senseMap)) {
      if (!entry || typeof entry !== 'object') continue;
      for (const rec of (Array.isArray(entry.records) ? entry.records : [])) {
        if (!rec || typeof rec !== 'object') continue;
        const rd = rec.at ? fsrsDay(rec.at) : null;
        if (!winRange.matchesDay(rd)) continue;

        if (rec.sawAnswerFirst) {
          postRevealExcludedCount++;
          continue;
        }
        const stg = String(rec.stage || '');
        const out = String(rec.outcome || '');
        const isFirstTryGradable = out === 'firstTryHit' || out === 'firstTryMiss';

        if (isFirstTryGradable) {
          objFirstDen++;
          if (out === 'firstTryHit') objFirstHit++;
          ctxDen++;
          if (out === 'firstTryHit') ctxHit++;
        } else if (out === 'pending_review') {
          objFirstPending++;
        }

        if (stg === 'day1') {
          if (isFirstTryGradable) { d1Den++; if (out === 'firstTryHit') d1Hit++; }
          else if (out === 'pending_review') d1Pending++;
          else if (out === 'untested') d1Untested++;
          else if (out === 'skipped') d1Skipped++;
        } else if (stg === 'day7') {
          if (isFirstTryGradable) { d7Den++; if (out === 'firstTryHit') d7Hit++; }
          else if (out === 'pending_review') d7Pending++;
          else if (out === 'untested') d7Untested++;
          else if (out === 'skipped') d7Skipped++;
        }
      }
    }

    // Count untested Day-7 / Day-1 items from verifyQueue — strictly time-windowed! (NEVER marked wrong!)
    const vqMap = options.verifyQueue && typeof options.verifyQueue === 'object' ? options.verifyQueue : {};
    for (const qItem of Object.values(vqMap)) {
      if (!qItem || typeof qItem !== 'object') continue;
      if (qItem.status !== 'untested') continue;
      const qd = qItem.updatedAt ? fsrsDay(qItem.updatedAt) : (qItem.dueDateYmd ? ymdToFsrsDay(qItem.dueDateYmd) : null);
      if (!winRange.matchesDay(qd)) continue;
      if (qItem.stage === 'day7') d7Untested++;
      else if (qItem.stage === 'day1') d1Untested++;
    }

    // Micro-drill stats strictly separated by drillType — strictly time-windowed!
    const microByType = {
      sentence_sense: { hit: 0, den: 0, pending: 0 },
      context_locator: { hit: 0, den: 0, pending: 0 },
      collocation_cloze: { hit: 0, den: 0, pending: 0 },
    };
    for (const mev of (Array.isArray(options.microDrillEvents) ? options.microDrillEvents : [])) {
      if (!mev || typeof mev !== 'object' || !microByType[mev.drillType]) continue;
      const md = mev.at ? fsrsDay(mev.at) : null;
      if (!winRange.matchesDay(md)) continue;
      if (mev.outcome === 'firstTryHit') { microByType[mev.drillType].den++; microByType[mev.drillType].hit++; }
      else if (mev.outcome === 'firstTryMiss') { microByType[mev.drillType].den++; }
      else if (mev.outcome === 'pending_review') { microByType[mev.drillType].pending++; }
    }

    const smoothRecallGte3 = makeMetricBucket('顺利想起率（g>=3）', reviewGradeDist[2] + reviewGradeDist[3], reviewCount, { windowLabel });
    const selfRatedRecallInclHard = makeMetricBucket('自评想起率（含费力 g>=2）', v2ReviewGte2, v2ReviewCount, {
      windowLabel,
      legacyExcludedCount: legacyReviewCount,
    });
    const hardShareG2 = makeMetricBucket('费力想起占比（g==2）', v2ReviewG2, v2ReviewCount, {
      windowLabel,
      legacyExcludedCount: legacyG2Count,
    });
    const legacyQuizBucket = makeMetricBucket('历史未分型测验（v4.2前）', legacyQuizHit, legacyQuizDen, { windowLabel });

    const buckets = {
      objectiveFirstAttempt: makeMetricBucket('客观首答', objFirstHit, objFirstDen, {
        windowLabel,
        pendingCount: objFirstPending,
        postRevealExcludedCount,
        legacyQuizExcludedCount: legacyQuizDen,
      }),
      choiceRecognition: makeMetricBucket('选择认义', choiceHit, choiceDen, { windowLabel }),
      listeningDisambig: makeMetricBucket('听音辨词', listenHit, listenDen, {
        windowLabel,
        audioUnrecognizedCount: listenAudioUnrec,
        meaningUnrecalledCount: listenMeaningUnrec,
      }),
      spelling: makeMetricBucket('拼写', spellHit, spellDen, {
        windowLabel,
        selfCheckedHandwritingCount: spellSelfPractice,
      }),
      contextSense: makeMetricBucket('语境判义', ctxHit, ctxDen, { windowLabel }),
      sameDayRelearn: makeMetricBucket('同日重练', relearnGte2, relearnCount, {
        windowLabel,
        excludedFromReviewDenominator: true,
        isNextDayMastered: false,
      }),
      nextDayVerify: makeMetricBucket('隔日复测', d1Hit, d1Den, {
        windowLabel,
        pendingCount: d1Pending,
        untestedCount: d1Untested,
        skippedCount: d1Skipped,
      }),
      day7Verify: makeMetricBucket('第7天复测', d7Hit, d7Den, {
        windowLabel,
        pendingCount: d7Pending,
        untestedCount: d7Untested,
        skippedCount: d7Skipped,
      }),
    };

    const microDrillsByType = {
      sentence_sense: makeMetricBucket(DRILL_TYPES.sentence_sense.label, microByType.sentence_sense.hit, microByType.sentence_sense.den, { pendingCount: microByType.sentence_sense.pending }),
      context_locator: makeMetricBucket(DRILL_TYPES.context_locator.label, microByType.context_locator.hit, microByType.context_locator.den, { pendingCount: microByType.context_locator.pending }),
      collocation_cloze: makeMetricBucket(DRILL_TYPES.collocation_cloze.label, microByType.collocation_cloze.hit, microByType.collocation_cloze.den, { pendingCount: microByType.collocation_cloze.pending }),
    };

    return {
      ratingSchemaVersion: RATING_SCHEMA_VERSION,
      windowLabel,
      windowDays: options.windowDays ?? null,
      flipTotal: flipEvents.length,
      uniqueWords: flipWordSet.size,
      newCount,
      reviewCount,
      reviewGradeDist,
      relearnCount,
      relearnExcludedFromReviewDenom: true,
      smoothRecallGte3,
      selfRatedRecallInclHard,
      hardShareG2,
      sameDayPromoted1To2: {
        count: sameDayPromotedWords.length,
        words: sameDayPromotedWords,
        entries: promotedEntries,
        isNextDayMastered: false,
        note: '同日 1→2 档属于当日短时复看提升，不计作隔日已记住，优先进入次日无选项语境验证。',
      },
      legacyInfo: {
        legacyEventCount,
        legacyReviewCount,
        legacyG2Count,
        v2ReviewCount,
        legacyQuizCount: legacyQuizDen,
        legacyQuiz: legacyQuizBucket,
        hasLegacyEvents: legacyEventCount > 0 || legacyQuizDen > 0,
        note: legacyG2Count > 0
          ? `含 ${legacyG2Count} 条旧版 2 档（原标签「模糊」），严格保留原义，绝不追溯改算为“想对”。`
          : (legacyQuizDen > 0 ? `含 ${legacyQuizDen} 条 v4.2 前历史未分型测验，已单独列示，不与新分桶混算。` : ''),
      },
      buckets,
      microDrillsByType,
    };
  }

  function harvestMultiSourceSentences(rawWord, wordObj, opts = {}) {
    const key = normWord(rawWord);
    const pool = [];
    const seenEn = new Set();
    const collocations = [];
    const seenCol = new Set();
    const extraGlosses = [];

    const addCollocation = ph => {
      const s = String(ph || '').trim();
      if (!s || s.length > 80) return;
      const k = normSentenceKey(s);
      if (seenCol.has(k)) return;
      seenCol.add(k);
      collocations.push(s);
    };
    const addSentence = ({ en, zh = '', cue = '', source = 'deck', senseIndex = null, meaningZh = '', phrase = '' }) => {
      const cleanEn = String(en || '').trim();
      if (!cleanEn) return;
      const k = normSentenceKey(cleanEn);
      if (seenEn.has(k)) return;
      seenEn.add(k);
      pool.push({
        en: cleanEn,
        zh: String(zh || '').trim(),
        cue: String(cue || '').trim(),
        source,
        senseIndex: Number.isInteger(senseIndex) ? senseIndex : null,
        meaningZh: String(meaningZh || '').trim(),
        phrase: String(phrase || '').trim(),
      });
    };

    // 1. Personal collected senses (highest priority for user's own reading context)
    const collected = Array.isArray(wordObj?.personal?.collectedSenses)
      ? wordObj.personal.collectedSenses
      : (Array.isArray(wordObj?.collectedSenses) ? wordObj.collectedSenses : []);
    for (const cs of collected) {
      if (!cs || cs.archived) continue;
      if (cs.phraseOrExample) {
        if (isFullEnglishSentence(cs.phraseOrExample)) {
          addSentence({ en: cs.phraseOrExample, zh: cs.zhExample || '', cue: cs.contextLocation || '', source: 'personal', meaningZh: cs.targetSense || '' });
        } else {
          addCollocation(cs.phraseOrExample);
        }
      }
    }

    // 2. wordObj.examples[] (core Day-1 words & curated multi-meaning examples)
    if (Array.isArray(wordObj?.examples)) {
      wordObj.examples.forEach((ex, idx) => {
        if (!ex || typeof ex !== 'object') return;
        if (ex.phrase) addCollocation(ex.phrase);
        if (ex.en) {
          addSentence({ en: ex.en, zh: ex.zh || '', source: 'examples', senseIndex: idx + 1, meaningZh: ex.meaning || '', phrase: ex.phrase || '' });
        }
      });
    }

    // 3. wordObj.deepExample
    if (wordObj?.deepExample && wordObj.deepExample.en) {
      addSentence({ en: wordObj.deepExample.en, zh: wordObj.deepExample.zh || '', source: 'deepExample', senseIndex: 1 });
    }

    // 4. wordObj.aiExamples[] (deduplicating identical sentences across glossSources, attaching matched gloss meaningZh)
    if (Array.isArray(wordObj?.aiExamples)) {
      const refGlosses = Array.isArray(wordObj?.glosses) && wordObj.glosses.length
        ? wordObj.glosses
        : (Array.isArray(wordObj?.cetGlosses) ? wordObj.cetGlosses : []);
      for (const ex of wordObj.aiExamples) {
        if (!ex || typeof ex !== 'object') continue;
        if (Array.isArray(ex.collocations)) ex.collocations.forEach(addCollocation);
        if (ex.en) {
          const sIdx = Number.isInteger(Number(ex.sense)) ? Number(ex.sense) : null;
          const srcArr = ex.glossSource && Array.isArray(wordObj?.[ex.glossSource]) ? wordObj[ex.glossSource] : refGlosses;
          const matchedGloss = sIdx && srcArr[sIdx - 1] ? String(srcArr[sIdx - 1]) : '';
          addSentence({
            en: ex.en,
            zh: ex.zh || '',
            source: 'aiExamples',
            senseIndex: sIdx,
            meaningZh: matchedGloss,
            phrase: Array.isArray(ex.collocations) ? (ex.collocations[0] || '') : '',
          });
        }
      }
    }

    // 5. wordObj.collocations (if present directly on word object)
    if (Array.isArray(wordObj?.collocations)) {
      for (const c of wordObj.collocations) {
        if (typeof c === 'string') addCollocation(c);
        else if (c && typeof c === 'object') {
          if (c.phrase) addCollocation(c.phrase);
          if (c.en) addSentence({ en: c.en, zh: c.zh || c.enZh || '', source: 'word_collocations', phrase: c.phrase || '', meaningZh: c.meaning || '' });
        }
      }
    }

    // 6. KaoyanPolysemyPack (120 curated polysemous entries)
    const kp = opts.polysemyPack || (typeof globalThis !== 'undefined' ? globalThis.KaoyanPolysemyPack : null);
    const kpEntries = Array.isArray(kp) ? kp : (Array.isArray(kp?.entries) ? kp.entries : []);
    if (key && kpEntries.length) {
      for (const entry of kpEntries) {
        if (!entry || normWord(entry.word) !== key) continue;
        if (entry.phrase) addCollocation(entry.phrase);
        if (entry.gloss) extraGlosses.push(entry.gloss);
        if (entry.en) {
          addSentence({ en: entry.en, zh: entry.zh || '', source: 'kaoyan_polysemy', meaningZh: entry.gloss || '', phrase: entry.phrase || '' });
        }
      }
    }

    // 7. KaoyanRichData (collocationBank & polysemyBank)
    const kr = opts.richData || (typeof globalThis !== 'undefined' ? globalThis.KaoyanRichData : null);
    if (key && kr && typeof kr === 'object') {
      const cols = typeof kr.findCollocations === 'function'
        ? (kr.findCollocations(key) || [])
        : (Array.isArray(kr.collocationBank) ? kr.collocationBank.filter(c => c && normWord(c.w) === key) : []);
      for (const c of cols) {
        if (!c) continue;
        if (c.phrase) addCollocation(c.phrase);
        if (c.en) {
          addSentence({ en: c.en, zh: c.enZh || c.zh || '', source: 'kaoyan_rich_collocation', meaningZh: c.zh || '', phrase: c.phrase || '' });
        }
      }
      const poly = typeof kr.findPolysemy === 'function'
        ? kr.findPolysemy(key)
        : (Array.isArray(kr.polysemyBank) ? kr.polysemyBank.find(p => p && normWord(p.w) === key) : null);
      if (poly && Array.isArray(poly.senses)) {
        for (const s of poly.senses) if (typeof s === 'string' && s.trim()) extraGlosses.push(s.trim());
      }
    }

    if (opts.fallbackSentence) {
      addSentence({ en: opts.fallbackSentence, source: 'fallback' });
    }

    return { pool, collocations, extraGlosses };
  }

  // Each reviewed row binds three different sentences to ONE sense.
  // Keep the old :sN identifiers available for saved attempts and existing queues.
  const contextRows = new Map([
    ["embrace", ["v.", "欣然接受，采纳", "接受|欣然接受|采纳", "embrace reforms", "The committee embraced the proposed reforms.", "委员会欣然接受了所提出的改革方案。", "Local schools have embraced new methods of teaching reading.", "当地学校已经采纳了新的阅读教学方法。", "Many businesses are embracing the idea of flexible working hours.", "许多企业正在接受弹性工作时间这一理念。"]],
    ["spring", ["n.", "山泉，泉水", "山泉|泉水|泉", "a mountain spring", "We filled our bottles at a mountain spring.", "我们在一处山泉旁灌满了水瓶。", "A clear spring flows from the rocks above the village.", "一股清泉从村庄上方的岩石间流出。", "The hikers followed a narrow path to a natural spring.", "徒步旅行者沿着一条小路来到一处天然泉眼旁。"]],
    ["charge", ["n.", "负责，主管", "负责|主管|掌管", "in charge of", "Helen is in charge of the school library.", "海伦负责管理学校图书馆。", "Who will be in charge of tomorrow's training session?", "谁将负责明天的培训？", "The hospital put a senior nurse in charge of the ward.", "医院安排了一名资深护士负责管理这个病区。"]],
    ["minute", ["adj.", "极小的，细微的", "极小的|微小的|细微的", "a minute difference", "The two samples showed only a minute difference in color.", "两个样本的颜色只有极细微的差别。", "The microscope revealed minute cracks in the metal surface.", "显微镜下可以看到金属表面的细微裂纹。", "This instrument can detect minute changes in air pressure.", "这台仪器能检测出气压的细微变化。"]],
    ["plant", ["n.", "工厂，生产厂", "工厂|生产厂|制造厂", "a manufacturing plant", "The company built a new plant to produce batteries.", "这家公司新建了一座生产电池的工厂。", "Nearly five hundred workers lost their jobs when the car plant closed.", "汽车厂关闭后，近五百名工人失去了工作。", "The milk is sent to a nearby processing plant.", "牛奶被送往附近的一家加工厂。"]],
    ["scale", ["v.", "缩减，削减", "缩减|削减|缩小规模", "scale back", "The company decided to scale back its expansion plans.", "公司决定缩减扩张计划的规模。", "The city scaled back bus services after passenger numbers fell.", "乘客人数下降后，该市缩减了公交服务。", "Farmers may have to scale back production during the drought.", "干旱期间，农民可能不得不缩减生产规模。"]],
    ["bear", ["v.", "承担，负担", "承担|负担|担负", "bear the cost", "The landlord must bear the cost of repairs.", "房东必须承担维修费用。", "Parents and schools share responsibility, but neither should bear it alone.", "家长和学校共同负有责任，但任何一方都不应独自承担。", "Investors bear the risk of losing their initial investment.", "投资者承担着损失初始投资的风险。"]],
    ["conduct", ["n.", "行为，举止", "行为|举止|行为表现", "professional conduct", "The coach praised the players for their conduct on the field.", "教练表扬了球员们在场上的行为表现。", "The hospital received several complaints about the doctor's professional conduct.", "医院收到了几起针对这名医生职业行为的投诉。", "Students are expected to maintain high standards of conduct during school trips.", "学校要求学生在校外旅行期间严格规范自己的行为。"]],
    ["account", ["n.", "叙述，描述", "叙述|描述|讲述", "give an account of", "The witness gave a detailed account of the accident.", "目击者详细叙述了事故经过。", "Her diary contains a vivid account of life at sea.", "她的日记里有一段关于海上生活的生动描述。", "The two survivors gave different accounts of the rescue.", "两名幸存者对救援经过的叙述各不相同。"]],
    ["current", ["n.", "水流", "水流|流动的水", "a strong current", "A strong current carried the boat downstream.", "一股强劲的水流把船冲向了下游。", "The swimmers struggled against the current to reach the shore.", "游泳者们奋力逆着水流游向岸边。", "Warm ocean currents bring heat to the northern coast.", "温暖的洋流把热量带到北部沿海地区。"]],
    ["bank", ["n.", "河岸", "河岸|河边|河畔", "the bank of a river", "We sat on the river bank and watched the ducks.", "我们坐在河岸上看鸭子。", "Several fishing boats were tied to the opposite bank.", "几艘渔船系在对岸。", "Heavy rain caused the river bank to collapse overnight.", "暴雨导致河岸在一夜之间坍塌。"]],
    ["fine", ["adj.", "微妙的", "微妙的|细微的|难以察觉的", "a fine distinction", "There is a fine distinction between confidence and pride.", "自信与自负之间有着微妙的区别。", "The translator noticed a fine difference in tone.", "译者注意到语气上有一处细微的差别。", "Experienced musicians can detect fine variations in pitch.", "经验丰富的音乐家能辨别出音高的细微变化。"]],
    ["figure", ["vi.", "起重要作用", "起重要作用|占重要地位|发挥重要作用", "figure prominently in", "Safety concerns figured prominently in our final decision.", "安全方面的考虑在我们的最终决定中起了重要作用。", "Public transport figures prominently in the city's development plans.", "公共交通在该市的发展规划中占有重要地位。", "Local traditions will figure prominently in the festival celebrations.", "当地传统将在节庆活动中占据重要地位。"]],
    ["sentence", ["vt.", "判刑", "判刑|判处刑罚|判处", "sentence someone to prison", "The judge sentenced the thief to two years in prison.", "法官判处那名窃贼两年监禁。", "The driver was sentenced to six months in prison for dangerous driving.", "那名司机因危险驾驶被判处六个月监禁。", "The court sentenced both men to life imprisonment for murder.", "法院以谋杀罪判处这两名男子终身监禁。"]],
    ["light", ["n.", "鉴于", "鉴于|考虑到|根据", "in light of", "In light of the storm warning, we canceled our trip.", "鉴于暴风雨预警，我们取消了行程。", "The committee revised its proposal in light of public feedback.", "委员会根据公众反馈修改了提案。", "Doctors reconsidered the treatment plan in light of recent research.", "鉴于近期的研究成果，医生们重新考虑了治疗方案。"]],
    ["present", ["vt.", "展示", "展示|呈现|展现", "present research findings", "The students presented their designs to the whole class.", "学生们向全班展示了自己的设计。", "Researchers presented their findings at an international conference.", "研究人员在一次国际会议上展示了研究成果。", "The museum presents local history through photographs and personal letters.", "这家博物馆通过照片和私人信件呈现当地历史。"]],
    ["right", ["n.", "权利", "权利|正当权利|应有权利", "the right to do something", "Every child has the right to receive an education.", "每个孩子都有接受教育的权利。", "Workers have the right to refuse unsafe tasks.", "工人有权拒绝不安全的工作任务。", "The new law protects consumers' right to privacy.", "这项新法律保护消费者的隐私权。"]],
    ["match", ["n.", "比赛", "比赛|竞赛|对决", "a football match", "We watched a football match after school yesterday.", "昨天放学后，我们看了一场足球比赛。", "Rain interrupted the tennis match during the second set.", "网球比赛进行到第二盘时因下雨而中断。", "The chess match ended in a draw after four hours.", "这场国际象棋比赛历时四小时，最终以平局收场。"]],
    ["rest", ["n.", "其余部分", "其余部分|剩余部分|余下部分", "the rest of", "I ate half the sandwich and saved the rest for later.", "我吃了一半三明治，把剩下的留到以后吃。", "She spent the rest of the afternoon reading novels.", "她用下午余下的时间读小说。", "The first chapter is shorter than the rest of the book combined.", "第一章比这本书其余部分加起来还短。"]],
    ["object", ["vi.", "反对", "反对|表示反对|提出异议", "object to doing something", "Some parents object to the new school uniform policy.", "一些家长反对学校新出台的校服规定。", "Residents objected to building a factory near their homes.", "居民们反对在自家附近建工厂。", "Several committee members objected to the proposed budget cuts.", "几名委员会成员对拟议中的预算削减方案提出了异议。"]],
    ["abrupt", ["adj.", "突然的", "突然的|骤然的|突如其来的", "an abrupt change", "The meeting came to an abrupt end.", "会议突然结束了。", "An abrupt drop in temperature damaged the crops.", "气温骤降损坏了庄稼。", "Investors were surprised by the abrupt change in government policy.", "政府政策的突然变化令投资者感到意外。"]],
    ["ambition", ["n.", "雄心", "雄心|抱负|雄心壮志", "political ambition", "Her ambition drove her to start her own business.", "她的雄心促使她自主创业。", "The young lawyer made no secret of his political ambition.", "这位年轻律师毫不掩饰自己的政治抱负。", "His ambition to transform public education inspired many teachers.", "他改革公共教育的雄心激励了许多教师。"]],
    ["ambitious", ["adj.", "有抱负的", "有抱负的|有雄心的|雄心勃勃的", "an ambitious young professional", "The ambitious student hopes to become a leading scientist.", "这位有抱负的学生希望成为顶尖科学家。", "An ambitious young chef opened a restaurant in Paris.", "一位雄心勃勃的年轻厨师在巴黎开了一家餐厅。", "The firm attracts ambitious graduates who want to lead teams.", "这家公司吸引了许多希望带领团队的有抱负的毕业生。"]],
    ["analysis", ["n.", "分析", "分析|剖析|解析", "a detailed analysis of", "Careful analysis revealed several errors in the report.", "仔细分析后，人们发现了报告中的几处错误。", "The article offers a detailed analysis of housing prices.", "这篇文章对房价进行了详细分析。", "Our analysis of voting patterns suggests a shift in public opinion.", "我们对投票模式的分析表明，公众舆论发生了变化。"]],
    ["appreciate", ["v.", "感谢", "感谢|感激|对…表示感谢", "appreciate someone's help", "I really appreciate your help with my homework.", "我非常感谢你在作业上给予我的帮助。", "We appreciate your patience during the repairs.", "感谢您在维修期间的耐心等待。", "The researchers appreciated the time volunteers devoted to the study.", "研究人员感谢志愿者为这项研究投入的时间。"]],
    ["characteristic", ["adj.", "特有的", "特有的|典型的|具有…特征的", "be characteristic of", "She greeted us with her characteristic warm smile.", "她带着她那特有的温暖笑容向我们打招呼。", "Heavy summer rains are characteristic of this region.", "夏季多暴雨是这一地区特有的气候特征。", "The painting displays the bold colors characteristic of his early work.", "这幅画展现了他早期作品特有的大胆用色。"]],
    ["characterize", ["v.", "描述", "描述|描绘|刻画", "characterize A as B", "The coach characterized the match as a tough battle.", "教练将这场比赛描述为一场硬仗。", "How would you characterize your relationship with your colleagues?", "你会怎样描述自己与同事的关系？", "Historians often characterize this period as an age of discovery.", "历史学家常把这一时期描述为一个探索发现的时代。"]],
    ["descendant", ["n.", "后代", "后代|后裔|子孙", "a direct descendant of", "She is a direct descendant of a famous poet.", "她是一位著名诗人的直系后代。", "Many descendants of the original settlers still live here.", "最早一批定居者的许多后代仍然住在这里。", "Modern birds are descendants of a group of dinosaurs.", "现代鸟类是某一类恐龙的后代。"]],
    ["elite", ["n.", "精英", "精英|精英阶层|精英群体", "the political elite", "The university once educated only the social elite.", "这所大学曾经只为社会精英提供教育。", "A small political elite controlled the country's resources.", "一小群政治精英掌控着这个国家的资源。", "The conference brought together the elite of the scientific community.", "这次会议汇聚了科学界的精英。"]],
    ["foresee", ["v.", "预见", "预见|预料|预知", "foresee the consequences", "Nobody could foresee the sudden rise in prices.", "没有人能预见物价会突然上涨。", "The engineers foresaw several problems with the original design.", "工程师预见到原设计会出现几个问题。", "Few economists foresaw how quickly the crisis would spread.", "很少有经济学家预见到这场危机会蔓延得如此之快。"]],
    ["fuel", ["n.", "燃料", "燃料|供能用的可燃物", "run out of fuel", "The truck ran out of fuel near the village.", "卡车在村子附近耗尽了燃料。", "Many rural families still use wood as fuel.", "许多农村家庭仍然用木材作燃料。", "Modern aircraft consume less fuel per passenger than older models.", "与老式飞机相比，现代飞机的人均燃料消耗量更低。"]],
    ["hostile", ["adj.", "敌对的", "敌对的|怀有敌意的|充满敌意的", "be hostile to", "The two countries remained hostile to each other.", "这两个国家一直相互敌对。", "The visiting team faced a hostile crowd.", "客队面对的是一群充满敌意的观众。", "Several newspapers adopted a hostile attitude toward the new government.", "几家报纸对新政府采取了敌对态度。"]],
    ["ideology", ["n.", "意识形态", "意识形态|思想体系|观念体系", "political ideology", "The two parties share a common political ideology.", "这两个政党有着相同的政治意识形态。", "Schools can transmit the dominant ideology of a society.", "学校能够传播一个社会的主流意识形态。", "The study examines how ideology shapes attitudes toward economic inequality.", "这项研究考察了意识形态如何影响人们对经济不平等的看法。"]],
    ["justify", ["v.", "证明…是正当的", "证明…是正当的|证明…有正当理由|论证…的正当性", "justify a decision", "Can you justify your decision to dismiss him?", "你能证明解雇他的决定是正当的吗？", "The government cited national security to justify the restrictions.", "政府以国家安全为由，试图证明这些限制措施是正当的。", "No potential benefit can justify experimenting on patients without their consent.", "无论可能带来多大益处，都不能成为未经患者同意就在其身上做实验的正当理由。"]],
    ["reign", ["n.", "在位期", "在位时期|统治时期|在位期间|在位期", "during the queen's reign", "The country prospered during the queen's reign.", "女王在位期间，国家繁荣昌盛。", "Several new cities were founded during his reign.", "他在位期间，人们建立了几座新城。", "The king's long reign ended in a civil war.", "这位国王漫长的在位期以一场内战告终。"]],
    ["restrict", ["v.", "限制；限定", "限制|限定|约束|限制进入实验室", "restrict access to the laboratory", "New safety rules restrict access to the laboratory.", "新的安全规定限制了人员进入实验室。", "The university restricts laboratory access to trained researchers.", "这所大学只允许受过培训的研究人员进入实验室。", "The hospital restricted access to its laboratory during the outbreak.", "疫情暴发期间，医院限制了人员进入其实验室。"]],
    ["spontaneous", ["adj.", "自发的", "自发的|自然产生的|未经安排的", "spontaneous applause", "Her speech drew spontaneous applause from the audience.", "她的演讲赢得了观众自发的掌声。", "Residents organized a spontaneous celebration after the victory.", "获胜后，居民们自发组织了一场庆祝活动。", "The announcement sparked spontaneous protests across the country.", "这项公告在全国各地引发了自发的抗议活动。"]],
    ["subtle", ["adj.", "微妙的", "微妙的|细微的|不易察觉的", "a subtle difference", "There is a subtle difference between these two colors.", "这两种颜色之间存在细微的差别。", "I noticed a subtle change in her tone.", "我注意到她的语气发生了微妙的变化。", "The translation fails to capture the original poem's subtle humor.", "译文未能传达原诗中微妙的幽默感。"]],
    ["surgeon", ["n.", "外科医生", "外科医师|外科大夫|外科医生", "a skilled surgeon", "The surgeon explained the operation to my family.", "外科医生向我的家人讲解了手术过程。", "A skilled surgeon repaired the damaged blood vessel.", "一位技术娴熟的外科医生修复了受损的血管。", "Young surgeons often practice their techniques on realistic models.", "年轻的外科医生常在仿真模型上练习手术技巧。"]],
    ["surgery", ["n.", "外科手术", "手术|外科手术治疗|外科手术", "undergo surgery", "My father needs surgery on his left knee.", "我父亲的左膝需要做手术。", "She returned to work six weeks after heart surgery.", "心脏手术六周后，她重新回到了工作岗位。", "The injured player underwent surgery to repair a torn ligament.", "那名受伤的运动员接受了手术，以修复撕裂的韧带。"]],
    ["temper", ["n.", "脾气", "脾性|性情|脾气", "lose one's temper", "He often loses his temper over small things.", "他常常因为小事发脾气。", "My sister has a quick temper but rarely holds grudges.", "我姐姐脾气急，但很少记仇。", "The manager learned to control his temper under pressure.", "这位经理学会了在压力下控制自己的脾气。"]],
    ["thesis", ["n.", "毕业论文", "学位论文|毕业论文", "write a thesis", "She wrote her thesis on modern Chinese literature.", "她的毕业论文研究的是中国现代文学。", "My professor suggested a new direction for my thesis.", "教授为我的毕业论文提出了一个新的研究方向。", "He defended his master's thesis before a panel of experts.", "他在专家评审小组面前进行了硕士学位论文答辩。"]],
    ["tow", ["v.", "拖引车辆", "拖车|牵引车辆|拖行车辆|拖引车辆", "tow a car", "A truck towed our car to the garage.", "一辆卡车把我们的汽车拖到了修理厂。", "The police towed away several illegally parked vehicles.", "警方拖走了几辆违规停放的汽车。", "A tractor towed the stranded bus out of the mud.", "一辆拖拉机把受困的公共汽车拖出了泥潭。"]],
    ["underlying", ["adj.", "深层的", "深层次的|潜在的|内在的|深层的", "the underlying cause", "We need to find the underlying cause of the problem.", "我们需要找出这个问题的深层原因。", "The dispute revealed underlying tensions between the two communities.", "这场争端暴露了两个社区之间深层的紧张关系。", "Researchers examined the underlying motives behind consumers' purchasing decisions.", "研究人员考察了消费者作出购买决定的深层动机。"]],
    ["verge", ["n.", "边缘", "边缘|边沿|临界点", "on the verge of collapse", "The old bridge was on the verge of collapse.", "那座旧桥已处于坍塌的边缘。", "Years of hunting brought the species to the verge of extinction.", "多年的捕猎使这个物种濒临灭绝。", "Rising costs pushed the small company to the verge of bankruptcy.", "不断上涨的成本把这家小公司推到了破产边缘。"]],
    ["versus", ["prep.", "对抗", "对阵|对战|与……交锋|对抗", "France versus Spain", "Tonight's football match is France versus Spain.", "今晚的足球比赛由法国队对阵西班牙队。", "The school announced a chess tournament featuring students versus teachers.", "学校宣布将举办一场学生对阵教师的国际象棋比赛。", "The election became a contest of reformers versus conservatives.", "这场选举演变成了改革派与保守派之间的对抗。"]],
    ["vicious", ["adj.", "恶毒的", "恶意的|狠毒的|刻毒的|恶毒的", "a vicious remark", "She made a vicious remark about his appearance.", "她对他的长相作了一番恶毒的评论。", "Someone spread a vicious rumor about the new teacher.", "有人散布了一个关于新老师的恶毒谣言。", "The journalist faced vicious personal attacks after publishing the report.", "那名记者发表报道后，遭到了恶毒的人身攻击。"]],
    ["violent", ["adj.", "暴力的", "使用暴力的|充满暴力的|具有暴力性质的|暴力的", "violent crime", "The city has seen a decline in violent crime.", "这座城市的暴力犯罪有所减少。", "The peaceful march turned violent after sunset.", "日落后，原本和平的游行演变成了暴力冲突。", "The film contains several violent scenes unsuitable for young children.", "这部影片含有几处不适合幼儿观看的暴力场面。"]]
  ]);
  // The offline supplement is keyed by the exact headword. Preserve all previous
  // identifiers, including personal senses and old :sN queue items.
  const examContexts = typeof window !== 'undefined' ? window.KaoyanContextRows : null;
  function examRow(key) {
    return examContexts && Object.prototype.hasOwnProperty.call(examContexts, key) ? examContexts[key] : null;
  }
  function focusExample(entry) {
    const key = normWord(entry?.word || entry);
    const first = SENSE_BANK[key]?.senses?.[0] || curatedContext(key, entry?.id);
    if (!first?.exposureSentence?.en) return null;
    const { en, zh } = first.exposureSentence;
    return { en, zh, meaning: first.meaningZh, pos: first.pos, phrase: first.collocation, senseId: first.senseId };
  }
  function curatedContext(word, wordId) {
    const legacy = contextRows.get(word);
    const sourceKey = wordId === 'w:humourous' ? 'humourous' : word;
    const row = legacy || examRow(sourceKey);
    if (!row) return null;
    const [pos, meaningZh, keys, collocation, ...pairs] = row;
    const senseId = sourceKey + (legacy ? ':context441' : ':ky442');
    const example = i => ({
      id: senseId + ':' + i, en: pairs[2*i], zh: pairs[2*i+1],
      sentenceSource: 'reviewed_context', isUnseenTransfer: i > 0,
      expectedKeywords: keys.split('|'),
    });
    return { word, wordId, senseId, pos, meaningZh, collocation,
      exposureSentence: example(0), nextDayTransferSentence: example(1), day7TransferSentence: example(2) };
  }

  function pickTransferSentencePair(pool, collocations, rawWord, pos, meaningZh, senseNo, idPrefix) {
    const baseKeywords = extractChineseKeywords(meaningZh);
    // Position in examples[] or deepExample is not a sense annotation.
    // Require a compatible gloss and a single unambiguous occurrence.
    const clean = text => String(text || '').replace(/^[a-z]+\.\s*/i,'').trim();
    const gloss = clean(meaningZh);
    const parts = gloss.split(/[，,、；;（）()]/).filter(x => x.length >= 2);
    const aligned = pool.filter(s => {
      const specified = clean(s.meaningZh);
      if (!gloss || !specified || !s.en) return false;
      if (specified !== gloss && !parts.some(k => specified === k && s.zh.includes(k))) return false;
      const head = String(rawWord).toLowerCase();
      const forms = new Set([head, head+'s', head+'es', head+'ed', head+'d', head+'ing', head.replace(/e$/,'')+'ing']);
      return (s.en.toLowerCase().match(/[a-z'-]+/g) || []).filter(w => forms.has(w)).length === 1;
    });
    const [exp, day1, day7] = aligned;
    const firstColloc = exp?.phrase || '';
    const mkSent = (srcObj, stageTag, isTransfer, forceFallback = false) => {
      if (srcObj && srcObj.en) {
        const kws = extractChineseKeywords(meaningZh);
        const cue = srcObj.cue || buildNonSpoilingContextHint(srcObj.en, rawWord, pos, srcObj.phrase || firstColloc);
        const sentSource = forceFallback ? 'single_sentence_fallback' : (srcObj.source || 'deck');
        return {
          id: `${idPrefix}-${stageTag}`,
          en: srcObj.en,
          zh: srcObj.zh || '',
          cue,
          expectedKeywords: kws.length ? kws : baseKeywords,
          sentenceSource: sentSource,
          isUnseenTransfer: Boolean(isTransfer && !forceFallback),
          ...(forceFallback ? {
            clozePrompt: maskWordInSentence(srcObj.en, rawWord),
            transferNote: '原句复习 · 暂无同义新句，不计迁移成绩。',
          } : {}),
        };
      }
      // Zero-sentence fallback: NEVER emit blank ""!
      const fallbackEn = rawWord + (pos ? '  ·  ' + pos : '');
      return {
        id: `${idPrefix}-${stageTag}`,
        en: fallbackEn,
        zh: '',
        cue: buildNonSpoilingContextHint(fallbackEn, rawWord, pos, firstColloc),
        expectedKeywords: baseKeywords,
        sentenceSource: 'single_sentence_fallback',
        isUnseenTransfer: false,
        clozePrompt: maskWordInSentence(fallbackEn, rawWord),
        transferNote: '普通回忆 · 暂无已核对的同义例句，不计迁移成绩。',
      };
    };

    const exposureSentence = mkSent(exp, 'exp', false, !exp);
    const nextDayTransferSentence = day1
      ? mkSent(day1, 'd1', true, false)
      : mkSent(exp, 'd1', false, true);
    const day7TransferSentence = day7
      ? mkSent(day7, 'd7', true, false)
      : mkSent(exp, 'd7', false, true);

    return {
      collocation: exp?.phrase || day1?.phrase || firstColloc || '',
      exposureSentence,
      nextDayTransferSentence,
      day7TransferSentence,
    };
  }

  function resolveSensesForWord(wordOrId, deckIndexOrOpts = {}) {
    const opts = normalizeLookupOpts(deckIndexOrOpts);
    let rawWord = '';
    let wordId = '';
    let wordObj = null;

    if (typeof wordOrId === 'string' || typeof wordOrId === 'number') {
      const s = String(wordOrId).trim();
      const foundObj = lookupWordObject(s, opts);
      if (foundObj) {
        wordObj = foundObj;
        rawWord = String(foundObj.word || '').trim();
        wordId = foundObj.id != null ? String(foundObj.id) : (s.startsWith('w:') ? s : `w:${normWord(rawWord)}`);
      } else if (s.startsWith('w:')) {
        wordId = s;
        rawWord = s.slice(2);
      } else {
        rawWord = s;
        wordId = `w:${normWord(s)}`;
      }
    } else if (wordOrId && typeof wordOrId === 'object') {
      wordObj = wordOrId;
      rawWord = String(wordObj.word || '').trim();
      wordId = wordObj.id != null ? String(wordObj.id) : `w:${normWord(rawWord)}`;
      if (!rawWord && wordId) {
        const foundObj = lookupWordObject(wordId, opts);
        if (foundObj) {
          wordObj = { ...foundObj, ...wordObj, word: foundObj.word };
          rawWord = String(foundObj.word || '').trim();
        }
      }
    }

    if (wordId === 'w:humourous') rawWord = 'humorous';
    const key = normWord(rawWord);
    const banked = SENSE_BANK[key];
    if (banked) {
      return {
        word: banked.word,
        wordId: wordObj?.id != null ? String(wordObj.id) : banked.wordId,
        senses: banked.senses,
      };
    }

    const { pool, collocations, extraGlosses } = harvestMultiSourceSentences(rawWord || wordId, wordObj, opts);
    const dynamicSenses = [];

    // 1. User-collected personal senses
    const collected = Array.isArray(wordObj?.personal?.collectedSenses)
      ? wordObj.personal.collectedSenses
      : (Array.isArray(wordObj?.collectedSenses) ? wordObj.collectedSenses : []);
    for (let i = 0; i < collected.length; i++) {
      const cs = collected[i];
      if (!cs || cs.archived || !cs.targetSense) continue;
      const pair = pickTransferSentencePair(pool, collocations, rawWord || wordId, cs.pos || '', cs.targetSense, i + 1, `${key || wordId}-cs-${i + 1}`);
      dynamicSenses.push({
        senseId: cs.senseKey || `${key || wordId}:cs:${i + 1}`,
        word: rawWord || wordId,
        wordId,
        pos: cs.pos || '',
        meaningZh: cs.targetSense,
        collocation: cs.phraseOrExample || pair.collocation,
        exposureSentence: pair.exposureSentence,
        nextDayTransferSentence: pair.nextDayTransferSentence,
        day7TransferSentence: pair.day7TransferSentence,
      });
    }

    // 2. Deck / personal / pack glosses (glosses -> cetGlosses -> cet4Glosses -> zh/meaning/gloss -> extraGlosses)
    const glossList = [];
    const pushGloss = g => {
      const s = String(g || '').trim();
      if (s && !glossList.includes(s)) glossList.push(s);
    };
    if (Array.isArray(wordObj?.glosses) && wordObj.glosses.length) wordObj.glosses.forEach(pushGloss);
    else if (Array.isArray(wordObj?.cetGlosses) && wordObj.cetGlosses.length) wordObj.cetGlosses.forEach(pushGloss);
    else if (Array.isArray(wordObj?.cet4Glosses) && wordObj.cet4Glosses.length) wordObj.cet4Glosses.forEach(pushGloss);
    if (!glossList.length) {
      if (typeof wordObj?.zh === 'string') pushGloss(wordObj.zh);
      if (typeof wordObj?.meaning === 'string') pushGloss(wordObj.meaning);
      if (typeof wordObj?.gloss === 'string') pushGloss(wordObj.gloss);
    }
    if (!glossList.length && extraGlosses.length) extraGlosses.forEach(pushGloss);

    const checked = curatedContext(key, wordId);
    if (checked) dynamicSenses.push(checked);
    const idBase = key || normWord(wordId) || 'word';
    for (let i = 0; i < glossList.length; i++) {
      const g = glossList[i];
      const posM = /^([A-Za-z]{1,6}\.)\s*(.*)$/.exec(g);
      const pos = posM ? posM[1] : '';
      const meaningZh = posM ? posM[2] : g;
      const pair = pickTransferSentencePair(pool, collocations, rawWord || wordId, pos, meaningZh, i + 1, `${idBase}-s${i + 1}`);
      dynamicSenses.push({
        senseId: `${idBase}:s${i + 1}`,
        word: rawWord || wordId,
        wordId,
        pos,
        meaningZh,
        collocation: pair.collocation,
        exposureSentence: pair.exposureSentence,
        nextDayTransferSentence: pair.nextDayTransferSentence,
        day7TransferSentence: pair.day7TransferSentence,
      });
    }

    if (!dynamicSenses.length) {
      const fallbackMeaning = String(opts.fallbackMeaning || wordObj?.zh || wordObj?.meaning || wordObj?.gloss || '').trim();
      const pair = pickTransferSentencePair(pool, collocations, rawWord || wordId, '', fallbackMeaning, 1, `${idBase}-s1`);
      dynamicSenses.push({
        senseId: `${idBase}:s1`,
        word: rawWord || wordId,
        wordId,
        pos: '',
        meaningZh: fallbackMeaning,
        collocation: pair.collocation,
        exposureSentence: pair.exposureSentence,
        nextDayTransferSentence: pair.nextDayTransferSentence,
        day7TransferSentence: pair.day7TransferSentence,
      });
    }
    if (!checked && !collected.length) {
      // Some examples reference cetGlosses, not glosses. Never join by ordinal across lists.
      const first = dynamicSenses.findIndex(x => x.exposureSentence.sentenceSource !== 'single_sentence_fallback');
      if (first > 0) dynamicSenses.unshift(dynamicSenses.splice(first, 1)[0]);
      if (first < 0) {
        for (const src of pool) {
          if (!src.meaningZh || !src.zh || !['aiExamples','examples','kaoyan_polysemy'].includes(src.source)) continue;
          const def = src.meaningZh.replace(/\s*\([a-z.]+\)\s*$/i, '').replace(/^[a-z]+\.\s*/i,'').trim();
          const matches = def.split(/[，,、；;（）()]/).map(x => x.trim()).filter(x => x.length >= 2 && src.zh.includes(x));
          if (!matches.length) {
            const referenced = glossList.flatMap(g => g.replace(/^[a-z]+\.\s*/i,'').split(/[，,、；;（）()]/));
            matches.push(...new Set(referenced.filter(x => x.length >= 2 && def.includes(x) && src.zh.includes(x))));
          }
          if (matches.length !== 1 || !/^[\u4e00-\u9fff]{2,10}$/.test(matches[0])) continue;
          const meaning = matches[0];
          const set = pool.filter(ex => ex.meaningZh === src.meaningZh && ex.zh.includes(meaning)).map(ex => ({...ex, meaningZh: meaning}));
          const id = key + ':aligned:' + meaning;
          const pair = pickTransferSentencePair(set, [], rawWord, '', meaning, 1, id);
          if (pair.exposureSentence.sentenceSource === 'single_sentence_fallback') continue;
          dynamicSenses.unshift({senseId:id, word:rawWord, wordId, pos:'', meaningZh:meaning,...pair});
          break;
        }
      }
    }
    return { word: rawWord || wordId, wordId, senses: dynamicSenses };
  }

  function getSingleSensePrompt(wordOrId, senseId = null, stage = 'day1', deckIndexOrOpts = {}) {
    const opts = normalizeLookupOpts(deckIndexOrOpts);
    let targetSense = senseId && SENSE_BY_ID[senseId] ? SENSE_BY_ID[senseId] : null;
    const resolved = resolveSensesForWord(targetSense ? targetSense.word : wordOrId, opts);
    if (!targetSense) {
      targetSense = (senseId && resolved.senses.find(s => s.senseId === senseId))
        || (senseId && senseId.endsWith(':default') ? resolved.senses[0] : null)
        || resolved.senses[0];
    }
    const otherSensesCollapsed = resolved.senses
      .filter(s => s.senseId !== targetSense.senseId)
      .map(s => ({
        senseId: s.senseId,
        pos: s.pos || '',
        meaningZh: s.meaningZh || '',
        collocation: s.collocation || '',
      }));

    const pickSentence = () => {
      if (stage === 'exposure') return targetSense.exposureSentence || targetSense.nextDayTransferSentence;
      if (stage === 'day7') return targetSense.day7TransferSentence || targetSense.nextDayTransferSentence || targetSense.exposureSentence;
      return targetSense.nextDayTransferSentence || targetSense.exposureSentence;
    };
    const chosen = pickSentence() || { id: `${targetSense.senseId}:${stage}`, en: '', zh: '', cue: '', expectedKeywords: [], sentenceSource: 'single_sentence_fallback', isUnseenTransfer: false };
    const hasCustom = Boolean(opts.customSentenceEn && String(opts.customSentenceEn).trim());
    const sentenceEn = hasCustom
      ? String(opts.customSentenceEn).trim()
      : (chosen.en || `Recall the target meaning of "${resolved.word}" in an academic reading context.`);
    const sentenceId = opts.customSentenceId || chosen.id || `${targetSense.senseId}:${stage}`;
    const sentenceSource = hasCustom ? 'custom_article' : (chosen.sentenceSource || 'deck');
    const knownSense = !senseId || senseId.endsWith(':default') || senseId === targetSense.senseId;
    const previousSentences = stage === 'day7' ? [targetSense.exposureSentence, targetSense.nextDayTransferSentence] : [targetSense.exposureSentence];
    const morningSeen = typeof window!=='undefined' && window.Morning?.seen?.(resolved.wordId,stage,targetSense.senseId);
    const isUnseenTransfer = knownSense && !hasCustom && !morningSeen && Boolean(chosen.isUnseenTransfer)
      && !previousSentences.some(s => s && normSentenceKey(s.en) === normSentenceKey(chosen.en));
    const canAutoGrade = isUnseenTransfer && ['sense_bank', 'reviewed_context'].includes(sentenceSource);
    const transferNote = hasCustom ? '自选原文 · 请对照上下文自行核对，不自动判分。'
      : morningSeen ? '晨读已见，仅作复练。' : !knownSense ? '原义项缺失，仅供自练。' : chosen.transferNote || '';
    const expectedKeywords = Array.isArray(chosen.expectedKeywords) && chosen.expectedKeywords.length
      ? [...chosen.expectedKeywords]
      : extractChineseKeywords(targetSense.meaningZh || '');
    const hintText = hasCustom
      ? buildNonSpoilingContextHint(sentenceEn, resolved.word, targetSense.pos || '', targetSense.collocation || '')
      : (chosen.cue || buildNonSpoilingContextHint(sentenceEn, resolved.word, targetSense.pos || '', targetSense.collocation || ''));
    const expectedClueTokens = extractEnglishClueTokens(sentenceEn, resolved.word, hintText);

    return {
      wordId: resolved.wordId,
      word: resolved.word,
      senseId: targetSense.senseId,
      pos: targetSense.pos || '',
      stage,
      sentenceId,
      sentenceSource,
      isUnseenTransfer,
      canAutoGrade,
      expectedKeywords,
      expectedClueTokens,
      preReveal: {
        targetWord: resolved.word,
        sentenceEn,
        sentenceSource,
        isUnseenTransfer,
        clozePrompt: chosen.clozePrompt || maskWordInSentence(sentenceEn, resolved.word),
        transferNote,
        hintText,
        promptZh: transferNote || '先回想这个词在本句中的意思，再找出判断依据。',
        cuePrompt: '句中哪几个词支撑了你的判断？',
        hasSpoiler: false,
      },
      postReveal: {
        meaningZh: targetSense.meaningZh || '',
        collocation: targetSense.collocation || '',
        sentenceZh: hasCustom ? (opts.customSentenceZh || '') : (chosen.zh || ''),
        sentenceExplain: hintText,
        otherSensesCollapsed,
      },
    };
  }

  function gradeOptionlessResponse(prompt, userResponseText, opts = {}) {
    const options = opts && typeof opts === 'object' ? opts : {};
    if (options.skipped === true) {
      return { outcome: 'skipped', label: '已跳过', gradable: false, reason: 'user_skipped' };
    }
    if (prompt?.isUnseenTransfer === false && prompt?.stage !== 'exposure' && prompt?.sentenceSource !== 'custom_article') {
      return { outcome: 'untested', label: '原词自练 · 迁移未测', gradable: false, reason: 'no_new_context' };
    }
    if (options.selfMarkedMiss === true) {
      return { outcome: 'firstTryMiss', label: '首答未想起', gradable: true, reason: 'user_marked_miss' };
    }
    if (options.usedHint === true) {
      return { outcome: 'hinted', label: '提示后想起', gradable: false, reason: 'hint_used' };
    }
    const text = String(userResponseText || '').trim();
    if (!text) {
      return { outcome: 'untested', label: '未测', gradable: false, reason: 'empty_response' };
    }
    const lower = text.toLowerCase();
    const rubric = Array.isArray(options.expectedKeywords) && options.expectedKeywords.length
      ? options.expectedKeywords
      : (Array.isArray(prompt?.expectedKeywords) && prompt.expectedKeywords.length
        ? prompt.expectedKeywords
        : extractChineseKeywords(prompt?.postReveal?.meaningZh || prompt?.meaningZh || ''));
    if (rubric.length > 0 && prompt?.canAutoGrade !== false) {
      // Avoid accepting a list of guesses or a keyword inside a negation.
      const answer = lower.replace(/[。.!！\s]+$/g, '').replace(/^(意思是|这里指|意为|指的是)/,'');
      const matched = rubric.find(kw => {
        const k = String(kw || '').trim().toLowerCase();
        if (!k) return false;
        if (answer === k) return true;
        if (k.length > 2 && k.endsWith('的') && answer === k.slice(0, -1)) return true;
        return false;
      });
      if (matched) {
        return { outcome: 'firstTryHit', label: '首答想对', gradable: true, matchedKeyword: matched, reason: 'rubric_match' };
      }
    }
    // Ungradable free-form answer without confirmed rubric match -> '待核' (NEVER auto-failed by strict string mismatch!)
    return {
      outcome: 'pending_review',
      label: '待核',
      gradable: false,
      needsSelfConfirm: true,
      reason: 'free_form_needs_confirmation',
    };
  }

  function recomputeSenseEvidenceDerived(entry, opts = {}) {
    if (!entry || typeof entry !== 'object') return entry;
    const records = Array.isArray(entry.records) ? entry.records : [];
    records.sort((a, b) => Number(a.at || 0) - Number(b.at || 0) || String(a.eventId).localeCompare(String(b.eventId)));

    let indepCount = 0;
    let indepHits = 0;
    let isolatedHit = Boolean(entry.isolatedHit || records.some(r => r && r.isolatedHit));
    let hadPostRevealBefore = false;
    let diagTag = '';
    let diagLabel = '';
    let contextPriority = Boolean(entry.contextPriority);
    let contextPriorityUpdatedAt = Number(entry.contextPriorityUpdatedAt || 0);
    let sawContextEvent = false;

    for (const r of records) {
      if (!r || typeof r !== 'object') continue;
      const saw = Boolean(r.sawAnswerFirst);
      const out = String(r.outcome || 'untested');
      const stg = String(r.stage || 'day1');
      const effAt = Math.max(Number(r.confirmedAt || 0), Number(r.at || 0));
      r.independentFirstAttempt = !saw && (out === 'firstTryHit' || out === 'firstTryMiss');

      if (r.independentFirstAttempt) {
        indepCount++;
        if (out === 'firstTryHit') indepHits++;
      }

      if ((hadPostRevealBefore || r.priorPostRevealSameDay === true) && stg === 'day1' && out === 'firstTryMiss') {
        diagTag = 'next_day_first_try_miss';
        diagLabel = '隔日首答失误';
      } else if (stg === 'day7' && out === 'untested') {
        diagTag = diagTag || 'day7_untested';
        diagLabel = diagLabel || '未测';
      } else if (!saw && out === 'firstTryHit') {
        diagTag = 'independent_transfer_hit';
        diagLabel = '独立迁移通过';
      }

      if (isolatedHit && !saw && out === 'firstTryMiss' && (stg === 'day1' || stg === 'day7' || stg === 'context' || stg === 'transfer')) {
        contextPriority = true;
        contextPriorityUpdatedAt = Math.max(contextPriorityUpdatedAt, effAt);
        sawContextEvent = true;
      } else if (!saw && out === 'firstTryHit' && stg === 'day7') {
        contextPriority = false;
        contextPriorityUpdatedAt = Math.max(contextPriorityUpdatedAt, effAt);
        sawContextEvent = true;
      }

      if (saw) hadPostRevealBefore = true;
    }

    if (!sawContextEvent && opts.preserveContextPriority !== true) {
      // Keep existing flag if no explicit trigger/clear event occurred yet
      contextPriority = Boolean(entry.contextPriority);
    }

    const lastRec = records.length ? records[records.length - 1] : null;
    entry.isolatedHit = isolatedHit;
    entry.independentFirstAttemptCount = indepCount;
    entry.independentFirstAttemptHits = indepHits;
    entry.contextPriority = contextPriority;
    entry.contextPriorityUpdatedAt = contextPriorityUpdatedAt;
    entry.priorityTag = contextPriority ? 'context_priority' : '';
    entry.diagnosticTag = diagTag;
    entry.diagnosticLabel = diagLabel;
    entry.lastOutcome = lastRec ? lastRec.outcome : (entry.lastOutcome || 'untested');
    entry.lastOutcomeLabel = OUTCOME_LABELS[entry.lastOutcome] || entry.lastOutcome;
    entry.lastStage = lastRec ? lastRec.stage : (entry.lastStage || '');
    entry.updatedAt = Math.max(Number(entry.updatedAt || 0), lastRec ? Math.max(Number(lastRec.at || 0), Number(lastRec.confirmedAt || 0)) : 0);
    return entry;
  }

  function recordVerificationAttempt(stateSlice = {}, attempt = {}) {
    const rawEv = stateSlice?.senseEvidence || stateSlice?.vocab?.senseEvidence || {};
    const rawVq = stateSlice?.verifyQueue || stateSlice?.vocab?.verifyQueue || {};
    const prevEvidence = rawEv && typeof rawEv === 'object' ? rawEv : {};
    const prevQueue = rawVq && typeof rawVq === 'object' ? rawVq : {};

    const senseEvidence = {};
    for (const [k, v] of Object.entries(prevEvidence)) {
      senseEvidence[k] = v && typeof v === 'object'
        ? { ...v, records: Array.isArray(v.records) ? v.records.map(r => ({ ...r })) : [] }
        : v;
    }
    const verifyQueue = {};
    for (const [k, v] of Object.entries(prevQueue)) {
      verifyQueue[k] = v && typeof v === 'object' ? { ...v } : v;
    }

    const senseId = String(attempt.senseId || '').trim();
    const wordId = String(attempt.wordId || '').trim();
    const word = String(attempt.word || (wordId.startsWith('w:') ? wordId.slice(2) : '')).trim();
    if (!senseId) {
      return { senseEvidence, verifyQueue, applied: false, reason: 'missing_sense_id', fsrsMutated: false, extraMinutesDeducted: 0 };
    }

    const at = Number.isFinite(Number(attempt.at)) ? Number(attempt.at) : Date.now();
    const stage = String(attempt.stage || 'day1');
    const outcome = String(attempt.outcome || 'untested');
    const sawAnswerFirst = Boolean(attempt.sawAnswerFirst);
    const eventId = String(attempt.eventId || '').trim()
      || `sv:${senseId}:${stage}:${at}:${Math.random().toString(36).slice(2, 7)}`;

    const existing = senseEvidence[senseId] || {
      senseId,
      wordId: wordId || `w:${normWord(word)}`,
      word,
      pos: String(attempt.pos || SENSE_BY_ID[senseId]?.pos || ''),
      meaningZh: String(attempt.meaningZh || SENSE_BY_ID[senseId]?.meaningZh || ''),
      contextPriority: false,
      contextPriorityUpdatedAt: 0,
      priorityTag: '',
      isolatedHit: false,
      diagnosticTag: '',
      diagnosticLabel: '',
      independentFirstAttemptCount: 0,
      independentFirstAttemptHits: 0,
      lastOutcome: '',
      lastOutcomeLabel: '',
      lastStage: '',
      updatedAt: 0,
      records: [],
    };

    if (existing.records.some(r => r && r.eventId === eventId)) {
      return { senseEvidence, verifyQueue, applied: false, reason: 'duplicate_event_id', fsrsMutated: false, extraMinutesDeducted: 0 };
    }

    const record = {
      eventId,
      stage,
      outcome,
      sawAnswerFirst,
      independentFirstAttempt: !sawAnswerFirst && (outcome === 'firstTryHit' || outcome === 'firstTryMiss'),
      responseText: String(attempt.responseText || '').trim().slice(0, 240),
      cueText: String(attempt.cueText || '').trim().slice(0, 240),
      sentenceId: String(attempt.sentenceId || '').trim().slice(0, 80),
      device: String(attempt.device || '').trim().slice(0, 48),
      at,
      ...(attempt.isolatedHit ? { isolatedHit: true } : {}),
      ...(attempt.priorPostRevealSameDay ? { priorPostRevealSameDay: true } : {}),
    };

    existing.records.push(record);
    if (attempt.isolatedHit) existing.isolatedHit = true;
    recomputeSenseEvidenceDerived(existing);
    senseEvidence[senseId] = existing;

    // Update matching verifyQueue item if present (or create completed tombstone for day1/day7)
    const queueKey = attempt.queueKey || `vq:${existing.wordId}:${senseId}:${stage}`;
    if (verifyQueue[queueKey] || stage === 'day1' || stage === 'day7') {
      const prevQ = verifyQueue[queueKey] || {
        queueKey,
        wordId: existing.wordId,
        word: existing.word,
        senseId,
        stage,
        dueDateYmd: beijingYmd(at),
        reason: 'recorded',
        createdAt: at,
      };
      verifyQueue[queueKey] = {
        ...prevQ,
        status: outcome === 'untested' ? 'untested' : (outcome === 'skipped' ? 'skipped' : 'completed'),
        outcomeLabel: existing.lastOutcomeLabel,
        updatedAt: Math.max(Number(prevQ.updatedAt || 0), at),
        completedEventId: outcome === 'untested' ? (prevQ.completedEventId || null) : eventId,
      };
    }

    return {
      senseEvidence,
      verifyQueue,
      applied: true,
      eventId,
      record,
      entry: existing,
      fsrsMutated: false,
      extraMinutesDeducted: 0,
    };
  }

  // Post-reveal honest self-confirmation for 'pending_review' ('待核') answers.
  // Resolves '待核' cleanly into 'firstTryHit' | 'firstTryMiss' | 'pending_review' without mutating FSRS!
  function confirmPendingVerification(stateSlice = {}, eventId, verdict = 'pending_review', opts = {}) {
    const rawEv = stateSlice?.senseEvidence || stateSlice?.vocab?.senseEvidence || {};
    const rawVq = stateSlice?.verifyQueue || stateSlice?.vocab?.verifyQueue || {};
    const prevEvidence = rawEv && typeof rawEv === 'object' ? rawEv : {};
    const prevQueue = rawVq && typeof rawVq === 'object' ? rawVq : {};

    const senseEvidence = {};
    for (const [k, v] of Object.entries(prevEvidence)) {
      senseEvidence[k] = v && typeof v === 'object'
        ? { ...v, records: Array.isArray(v.records) ? v.records.map(r => ({ ...r })) : [] }
        : v;
    }
    const verifyQueue = {};
    for (const [k, v] of Object.entries(prevQueue)) {
      verifyQueue[k] = v && typeof v === 'object' ? { ...v } : v;
    }

    const eid = String(eventId || '').trim();
    const normVerdict = verdict === 'hit' ? 'firstTryHit'
      : verdict === 'miss' ? 'firstTryMiss'
      : verdict === 'keep_pending' ? 'pending_review'
      : String(verdict || '');
    if (!eid || !['firstTryHit', 'firstTryMiss', 'pending_review'].includes(normVerdict)) {
      return { senseEvidence, verifyQueue, applied: false, reason: 'invalid_verdict_or_event_id', fsrsMutated: false, extraMinutesDeducted: 0 };
    }

    const at = Number.isFinite(Number(opts?.at)) ? Number(opts.at) : Date.now();
    let matchedSenseId = null;
    let matchedRec = null;

    const searchKeys = opts?.senseId && senseEvidence[opts.senseId]
      ? [opts.senseId, ...Object.keys(senseEvidence).filter(k => k !== opts.senseId)]
      : Object.keys(senseEvidence);

    for (const sid of searchKeys) {
      const entry = senseEvidence[sid];
      if (!entry || !Array.isArray(entry.records)) continue;
      const rec = entry.records.find(r => r && r.eventId === eid);
      if (rec) {
        matchedSenseId = sid;
        matchedRec = rec;
        break;
      }
    }

    if (!matchedSenseId || !matchedRec) {
      return { senseEvidence, verifyQueue, applied: false, reason: 'event_not_found', fsrsMutated: false, extraMinutesDeducted: 0 };
    }

    matchedRec.outcome = normVerdict;
    matchedRec.confirmedByUser = true;
    matchedRec.confirmedAt = Math.max(Number(matchedRec.at || 0), at);
    matchedRec.independentFirstAttempt = !matchedRec.sawAnswerFirst && (normVerdict === 'firstTryHit' || normVerdict === 'firstTryMiss');

    const entry = senseEvidence[matchedSenseId];
    recomputeSenseEvidenceDerived(entry);
    entry.updatedAt = Math.max(Number(entry.updatedAt || 0), matchedRec.confirmedAt);

    // Sync matching verifyQueue label & timestamp
    for (const [qk, qv] of Object.entries(verifyQueue)) {
      if (!qv || typeof qv !== 'object') continue;
      const byId = qv.completedEventId === eid;
      const byTuple = qv.senseId === matchedSenseId && qv.stage === matchedRec.stage && qv.wordId === entry.wordId;
      if (byId || byTuple) {
        verifyQueue[qk] = {
          ...qv,
          status: 'completed',
          outcomeLabel: OUTCOME_LABELS[normVerdict] || normVerdict,
          completedEventId: qv.completedEventId || eid,
          updatedAt: Math.max(Number(qv.updatedAt || 0), matchedRec.confirmedAt),
        };
      }
    }

    return {
      senseEvidence,
      verifyQueue,
      applied: true,
      eventId: eid,
      senseId: matchedSenseId,
      outcome: normVerdict,
      outcomeLabel: OUTCOME_LABELS[normVerdict] || normVerdict,
      record: matchedRec,
      entry,
      fsrsMutated: false,
      extraMinutesDeducted: 0,
    };
  }

  function recencyWeightForDaysAgo(daysAgo) {
    if (!Number.isFinite(daysAgo) || daysAgo <= 0) return 100;
    if (daysAgo === 1) return 100;
    if (daysAgo === 2) return 75;
    if (daysAgo === 3) return 55;
    if (daysAgo <= 7) return 35;
    return 10;
  }

  function buildVerificationCohort(params = {}) {
    const p = params && typeof params === 'object' ? params : {};
    const events = Array.isArray(p.events) ? p.events : [];
    const senseEvidence = p.senseEvidence && typeof p.senseEvidence === 'object' ? p.senseEvidence : {};
    const prevQueue = p.verifyQueue && typeof p.verifyQueue === 'object' ? p.verifyQueue : {};
    const nowMs = Number.isFinite(Number(p.nowMs)) ? Number(p.nowMs) : Date.now();
    const maxDaily = Math.max(1, Math.min(5, Math.trunc(Number(p.maxDaily) || 5)));
    const available = p.availableWordIds instanceof Set ? p.availableWordIds : null;
    const lookupOpts = {
      wordLookup: p.wordLookup,
      deckIndex: p.deckIndex || p.deck || p.words,
      polysemyPack: p.polysemyPack,
      richData: p.richData,
      personalWords: p.personalWords,
    };

    const todayYmd = beijingYmd(nowMs);
    const todayOrd = fsrsDay(nowMs);
    const updatedVerifyQueue = {};
    const day7MarkedUntested = [];

    for (const [qk, qv] of Object.entries(prevQueue)) {
      if (!qv || typeof qv !== 'object') continue;
      const copy = { ...qv };
      // Missed Day-7 window -> mark 'untested' ('未测'), NEVER wrong!
      if (copy.stage === 'day7' && (copy.status === 'pending' || copy.status === 'due')) {
        const expireCutoffYmd = shiftYmd(todayYmd, -2);
        const expiredByDate = copy.dueDateYmd && copy.dueDateYmd < expireCutoffYmd;
        const expiredByTs = Number(copy.expiresAt || 0) > 0 && nowMs > Number(copy.expiresAt);
        if (expiredByDate || expiredByTs) {
          copy.status = 'untested';
          copy.outcomeLabel = '未测';
          copy.updatedAt = Math.max(Number(copy.updatedAt || 0), nowMs);
          day7MarkedUntested.push(copy);
        }
      }
      updatedVerifyQueue[qk] = copy;
    }

    const candidatesByKey = new Map();

    const addCandidate = ({ wordId, word, senseId, stage, priority, priorityScore, recencyWeight, sourceDay, sourceEventAt, reason, dueDateYmd }) => {
      const sid = String(wordId || '').trim();
      if (!sid) return;
      if (available && !available.has(sid)) return;

      // Always resolve real headword & canonical senseId via deckIndex / wordLookup (NEVER raw numeric '10'/'34'/'45'!)
      const foundObj = lookupWordObject(sid, lookupOpts) || (word ? lookupWordObject(word, lookupOpts) : null);
      const resolved = resolveSensesForWord(foundObj || word || sid, lookupOpts);
      const wText = String(foundObj?.word || resolved.word || (sid.startsWith('w:') ? sid.slice(2) : sid)).trim();
      const canonicalSenseId = (senseId && !String(senseId).endsWith(':default'))
        ? String(senseId)
        : (resolved.senses[0]?.senseId || `${normWord(wText)}:s1`);

      const queueKey = `vq:${sid}:${canonicalSenseId}:${stage}`;
      const existingQ = updatedVerifyQueue[queueKey];
      if (existingQ && (existingQ.status === 'completed' || existingQ.status === 'skipped' || existingQ.status === 'untested')) {
        return;
      }

      const dedupKey = `${sid}|${canonicalSenseId}|${stage}`;
      const cand = {
        queueKey,
        wordId: sid,
        word: wText,
        senseId: canonicalSenseId,
        stage,
        dueDateYmd: dueDateYmd || todayYmd,
        status: 'due',
        reason,
        priority,
        priorityScore: Number(priorityScore || 0),
        recencyWeight: Number(recencyWeight || 0),
        sourceDay: sourceDay ?? null,
        sourceEventAt: Number(sourceEventAt || 0),
        skippable: true,
        createdAt: existingQ?.createdAt || nowMs,
        updatedAt: nowMs,
      };
      const prev = candidatesByKey.get(dedupKey);
      if (!prev || cand.recencyWeight > prev.recencyWeight || (cand.recencyWeight === prev.recencyWeight && cand.priorityScore > prev.priorityScore)) {
        candidatesByKey.set(dedupKey, cand);
      }
    };

    // 1. Existing due/pending queue items (highest urgency)
    for (const qv of Object.values(updatedVerifyQueue)) {
      if (!qv || (qv.status !== 'pending' && qv.status !== 'due')) continue;
      if (qv.dueDateYmd && qv.dueDateYmd > todayYmd) continue;
      addCandidate({
        wordId: qv.wordId,
        word: qv.word,
        senseId: qv.senseId,
        stage: qv.stage || 'day1',
        priority: 0,
        priorityScore: 100,
        recencyWeight: 120,
        sourceEventAt: Number(qv.updatedAt || qv.createdAt || nowMs),
        reason: qv.reason || 'scheduled_verify',
        dueDateYmd: qv.dueDateYmd || todayYmd,
      });
    }

    // 2. Priority 1: context_priority / sense-confused / previous miss + conditional Day-7 spot checks
    for (const entry of Object.values(senseEvidence)) {
      if (!entry || typeof entry !== 'object') continue;
      if (entry.contextPriority || entry.diagnosticTag === 'next_day_first_try_miss' || entry.lastOutcome === 'firstTryMiss') {
        addCandidate({
          wordId: entry.wordId,
          word: entry.word,
          senseId: entry.senseId,
          stage: 'day1',
          priority: 1,
          priorityScore: entry.contextPriority ? 98 : 92,
          recencyWeight: 115,
          sourceEventAt: Number(entry.updatedAt || nowMs),
          reason: entry.contextPriority ? 'context_priority' : 'sense_confused_or_miss',
          dueDateYmd: todayYmd,
        });
      } else if (entry.lastStage === 'day1' && entry.lastOutcome === 'firstTryHit' && entry.updatedAt) {
        const elapsedDays = (nowMs - Number(entry.updatedAt)) / DAY_MS;
        if (elapsedDays >= 6 && elapsedDays <= 9) {
          addCandidate({
            wordId: entry.wordId,
            word: entry.word,
            senseId: entry.senseId,
            stage: 'day7',
            priority: 3,
            priorityScore: 70,
            recencyWeight: 110,
            sourceEventAt: Number(entry.updatedAt || nowMs),
            reason: 'day7_spot_check',
            dueDateYmd: todayYmd,
          });
        }
      }
    }

    // 3. Filter prior flip events strictly to v2 schema (never let 2-week-old legacy v1 "模糊" crowd out yesterday's real words!)
    const priorV2Events = [];
    for (const ev of events) {
      if (!ev || typeof ev !== 'object') continue;
      if (ev.cap === 'enqueue' || ev.cap === 'skip' || ev.earlyRecheck || ev.mode === 'early_recheck') continue;
      if (ev.k !== 'new' && ev.k !== 'review' && ev.k !== 'relearn') continue;
      const d = ev.day != null ? Number(ev.day) : (ev.t ? fsrsDay(ev.t) : null);
      if (d == null || d >= todayOrd) continue;
      if (resolveRatingSchemaVersion(ev) < 2) continue;
      priorV2Events.push({ ev, d });
    }

    // 3a. Same-day 1 -> 2 promotions from recent v2 study days (yesterday FIRST!)
    const priorAnalysis = analyzeFourGradeMetrics(priorV2Events.map(x => x.ev));
    const latestPromoByWord = new Map();
    for (const entry of (priorAnalysis.sameDayPromoted1To2.entries || [])) {
      const prev = latestPromoByWord.get(entry.wordId);
      if (!prev || Number(entry.day || 0) > Number(prev.day || 0) || Number(entry.promotedAt || 0) > Number(prev.promotedAt || 0)) {
        latestPromoByWord.set(entry.wordId, entry);
      }
    }
    for (const [wid, promo] of latestPromoByWord.entries()) {
      const daysAgo = Math.max(1, todayOrd - Number(promo.day || (todayOrd - 1)));
      addCandidate({
        wordId: wid,
        word: null,
        senseId: null,
        stage: 'day1',
        priority: 2,
        priorityScore: 88,
        recencyWeight: recencyWeightForDaysAgo(daysAgo),
        sourceDay: promo.day,
        sourceEventAt: Number(promo.promotedAt || 0),
        reason: 'same_day_1_to_2_promotion',
        dueDateYmd: todayYmd,
      });
    }

    // 4. Repeated & recent g === 2 hard words from recent v2 study days (yesterday FIRST!)
    const hardInfo = new Map();
    for (const { ev, d } of priorV2Events) {
      if (Number(ev.g) !== 2) continue;
      const wid = String(ev.w || '');
      if (!wid) continue;
      const cur = hardInfo.get(wid) || { count: 0, latestDay: 0, latestAt: 0 };
      cur.count++;
      if (d > cur.latestDay) cur.latestDay = d;
      cur.latestAt = Math.max(cur.latestAt, Number(ev.t || 0));
      hardInfo.set(wid, cur);
    }
    for (const [wid, info] of hardInfo.entries()) {
      const daysAgo = Math.max(1, todayOrd - info.latestDay);
      addCandidate({
        wordId: wid,
        word: null,
        senseId: null,
        stage: 'day1',
        priority: info.count >= 2 ? 2.5 : 3.5,
        priorityScore: info.count >= 2 ? (78 + Math.min(8, info.count)) : 65,
        recencyWeight: recencyWeightForDaysAgo(daysAgo),
        sourceDay: info.latestDay,
        sourceEventAt: info.latestAt,
        reason: info.count >= 2 ? 'repeated_hard_g2' : 'recent_hard_g2',
        dueDateYmd: todayYmd,
      });
    }

    // Recency-first sort: (recencyWeight DESC, priorityScore DESC, sourceEventAt DESC, word ASC)
    const candidates = [...candidatesByKey.values()].sort((a, b) =>
      (b.recencyWeight - a.recencyWeight)
      || (b.priorityScore - a.priorityScore)
      || ((b.sourceEventAt || 0) - (a.sourceEventAt || 0))
      || a.word.localeCompare(b.word)
      || a.senseId.localeCompare(b.senseId)
    );
    // A dictionary fallback is useful for normal study, never for a new-context test.
    const selected = [];
    for (const item of candidates) {
      if (selected.length >= maxDaily) break;
      if (p.requireTransfer) {
        const probe = getSingleSensePrompt(item.wordId, item.senseId, item.stage, lookupOpts);
        if (!probe.isUnseenTransfer) continue;
      }
      selected.push(item);
    }
    for (const item of selected) {
      updatedVerifyQueue[item.queueKey] = {
        ...item,
        ...(item.stage === 'day7' ? { expiresAt: nowMs + 2 * DAY_MS } : {}),
      };
    }

    return {
      items: selected,
      totalCandidates: candidates.length,
      maxDaily,
      updatedVerifyQueue,
      day7MarkedUntested,
      fsrsMutated: false,
    };
  }

  // ---- E: Optional 3-5 Minute Micro-Drills on Stuck Words (Early-Exit & Resume, Never Forced on Fluent Words) ----
  function maskWordInSentence(sentence, targetWord) {
    const raw = String(sentence || '');
    const clean = String(targetWord || '').trim();
    if (!raw || !clean) return raw;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Exact tokens first: do not hide 'art' inside 'article', or 'in' inside 'include'.
    const exact = new RegExp('\\b' + escaped + '\\b', 'gi');
    if (exact.test(raw)) return raw.replace(exact, '______');
    if (clean.toLowerCase() === 'foresee') return raw.replace(/\b(?:foresaw|foreseen|foresees|foreseeing)\b/gi, '______');
    const stem = clean.length > 4 && /[ey]$/i.test(clean) ? clean.slice(0, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : escaped;
    const rx = new RegExp(`\\b(${escaped}[a-z]*|${stem}(?:s|es|ed|ing|er|est|ies|ied))\\b`, 'gi');
    return raw.replace(rx, '______');
  }

  function isFluentCard(card) {
    if (!card || typeof card !== 'object') return false;
    if (card.phase === 'known') return true;
    const ivl = Number(card.ivl || 0);
    const grade = Number(card.grade || 0);
    const lapses = Number(card.lapses || 0);
    return card.phase === 'review' && ivl >= 21 && grade >= 3 && lapses === 0;
  }

  function createMicroDrillSession(params = {}) {
    const p = params && typeof params === 'object' ? params : {};
    const drillType = DRILL_TYPES[p.drillType] ? p.drillType : 'sentence_sense';
    const maxItems = Math.max(1, Math.min(8, Math.trunc(Number(p.maxItems) || 5)));
    const maxMinutes = Math.max(3, Math.min(5, Math.trunc(Number(p.maxMinutes) || 5)));
    const nowMs = Number.isFinite(Number(p.nowMs)) ? Number(p.nowMs) : Date.now();
    const includeFluent = Boolean(p.includeFluent);
    const fluentSet = new Set((Array.isArray(p.fluentWordIds) ? p.fluentWordIds : []).map(String));
    const cardsMap = p.cards && typeof p.cards === 'object' ? p.cards : null;
    if (!includeFluent && cardsMap) {
      for (const [cid, card] of Object.entries(cardsMap)) {
        if (isFluentCard(card)) fluentSet.add(String(cid));
      }
    }
    const stuckList = Array.isArray(p.stuckWordIds) ? p.stuckWordIds : [];
    const lookupOpts = {
      wordLookup: typeof p.wordLookup === 'function' ? p.wordLookup : null,
      deckIndex: p.deckIndex || p.deck || p.words,
      polysemyPack: p.polysemyPack,
      richData: p.richData,
      personalWords: p.personalWords,
    };

    const items = [];
    const seen = new Set();
    for (const rawTarget of stuckList) {
      if (items.length >= maxItems) break;
      const targetId = typeof rawTarget === 'object' && rawTarget ? String(rawTarget.wordId || rawTarget.id || '') : String(rawTarget || '');
      const senseId = typeof rawTarget === 'object' && rawTarget ? (rawTarget.senseId || null) : null;
      if (!targetId || (!includeFluent && fluentSet.has(targetId)) || seen.has(`${targetId}|${senseId || ''}`)) continue;
      seen.add(`${targetId}|${senseId || ''}`);

      const wordInput = lookupWordObject(targetId, lookupOpts) || targetId;
      const prompt = getSingleSensePrompt(wordInput, senseId, 'day1', lookupOpts);
      if (!prompt.isUnseenTransfer && !(drillType === 'collocation_cloze' && prompt.postReveal.sentenceZh && prompt.postReveal.collocation)) continue;
      let drillPromptText = prompt.preReveal.sentenceEn;
      let instruction = DRILL_TYPES[drillType].desc;
      if (drillType === 'collocation_cloze') {
        const masked = maskWordInSentence(prompt.preReveal.sentenceEn || prompt.postReveal.collocation, prompt.word);
        drillPromptText = masked.includes('______')
          ? masked
          : `${masked || prompt.postReveal.collocation || ''} (______)`.trim();
        instruction = `结合语境与搭配提示（${prompt.postReveal.meaningZh || '根据句意'}），补全空缺词形：`;
      } else if (drillType === 'context_locator') {
        instruction = '读短句，找出最能决定标亮词词义的 2–3 个英文语境线索词：';
      }

      const expectedClueTokens = Array.isArray(prompt.expectedClueTokens) && prompt.expectedClueTokens.length
        ? prompt.expectedClueTokens
        : extractEnglishClueTokens(prompt.preReveal.sentenceEn, prompt.word, prompt.postReveal.sentenceExplain);

      items.push({
        itemIndex: items.length,
        wordId: prompt.wordId,
        word: prompt.word,
        senseId: prompt.senseId,
        pos: prompt.pos || '',
        drillType,
        instruction,
        promptText: drillPromptText,
        sourceSentenceEn: prompt.preReveal.sentenceEn,
        sentenceZh: prompt.postReveal.sentenceZh || '',
        sentenceSource: prompt.sentenceSource,
        targetSense: prompt.postReveal.meaningZh || '',
        targetClue: prompt.postReveal.sentenceExplain || prompt.preReveal.hintText || '',
        expectedAnswer: drillType === 'collocation_cloze' ? prompt.word : (prompt.postReveal.meaningZh || ''),
        expectedCue: prompt.postReveal.sentenceExplain || prompt.preReveal.hintText || '',
        expectedClueTokens,
        collocation: prompt.postReveal.collocation || '',
        canAutoGrade: prompt.canAutoGrade,
        expectedKeywords: prompt.expectedKeywords || [],
      });
    }

    return {
      sessionId: `md:${drillType}:${nowMs}:${Math.random().toString(36).slice(2, 6)}`,
      drillType,
      drillLabel: DRILL_TYPES[drillType].label,
      maxMinutes,
      optional: true,
      status: items.length ? 'active' : 'empty',
      items,
      pos: 0,
      answers: [],
      lastFeedback: null,
      statsByType: {
        sentence_sense: { hit: 0, miss: 0, pending: 0, skipped: 0 },
        context_locator: { hit: 0, miss: 0, pending: 0, skipped: 0 },
        collocation_cloze: { hit: 0, miss: 0, pending: 0, skipped: 0 },
      },
      startedAt: nowMs,
      resumedAt: nowMs,
      pausedAt: null,
      elapsedMs: 0,
      excludedFluentCount: fluentSet.size,
    };
  }

  function gradeClozeWord(responseText, targetWord, sourceSentenceEn = '') {
    const normAns = normWord(responseText).replace(/^[^a-z]+|[^a-z]+$/g, '');
    if (!normAns) return { outcome: 'skipped', matched: false, matchedTokens: [] };
    const validForms = buildWordInflectionSet(targetWord);
    // Also accept the exact surface form present in sourceSentenceEn if it matches the masked slot
    const sentTokens = String(sourceSentenceEn || '').toLowerCase().match(/[a-z]+/g) || [];
    const base = normWord(targetWord);
    for (const st of sentTokens) {
      if (validForms.has(st)) validForms.add(st);
      else if (base.length >= 4 && st === base) validForms.add(st);
    }
    if (validForms.has(normAns)) {
      return { outcome: 'firstTryHit', matched: true, matchedTokens: [normAns] };
    }
    return { outcome: 'firstTryMiss', matched: false, matchedTokens: [] };
  }

  function gradeContextLocator(item, responseText, opts = {}) {
    if (opts.skipped === true) return { outcome: 'skipped', matched: false, matchedTokens: [] };
    const raw = String(responseText || '').trim();
    if (!raw) return { outcome: 'skipped', matched: false, matchedTokens: [] };

    const targetForms = buildWordInflectionSet(item.word);
    const clueSet = new Set((Array.isArray(item.expectedClueTokens) ? item.expectedClueTokens : extractEnglishClueTokens(item.sourceSentenceEn || item.promptText, item.word, item.expectedCue)).map(t => String(t).toLowerCase()));
    const sentenceContentSet = new Set(extractEnglishClueTokens(item.sourceSentenceEn || item.promptText, item.word, ''));

    const userEnTokens = (raw.toLowerCase().match(/[a-z]{3,}/g) || [])
      .filter(t => !EN_STOPWORDS.has(t) && !targetForms.has(t));

    if (userEnTokens.length > 0) {
      const matched = [...new Set(userEnTokens.filter(t => clueSet.has(t) || sentenceContentSet.has(t)))];
      if (matched.length > 0) {
        return { outcome: 'firstTryHit', matched: true, matchedTokens: matched };
      }
      return { outcome: 'firstTryMiss', matched: false, matchedTokens: [] };
    }
    // Non-English free-form context explanation -> honest '待核' (never auto-failed!)
    return { outcome: 'pending_review', matched: false, matchedTokens: [] };
  }

  function answerMicroDrill(session, result = {}) {
    if (!session || typeof session !== 'object' || session.status === 'completed' || session.status === 'empty') {
      return session;
    }
    const idx = Number.isInteger(result.itemIndex) ? result.itemIndex : session.pos;
    const item = session.items[idx];
    if (!item) return session;
    const at = Number.isFinite(Number(result.at)) ? Number(result.at) : Date.now();
    const nextAnswers = Array.isArray(session.answers) ? [...session.answers] : [];
    const evId = String(result.eventId || `${session.sessionId}:i${idx}`);
    if (nextAnswers.some(a => a && a.eventId === evId)) {
      return session;
    }

    const cleanResp = String(result.responseText || '').trim().slice(0, 200);
    let outcome = result.outcome;
    let matchedTokens = [];
    if (outcome === 'hit') outcome = 'firstTryHit';
    else if (outcome === 'miss') outcome = 'firstTryMiss';

    if (!outcome) {
      if (result.skipped === true) {
        outcome = 'skipped';
      } else if (session.drillType === 'collocation_cloze') {
        const g = gradeClozeWord(cleanResp, item.word, item.sourceSentenceEn || item.promptText);
        outcome = g.outcome;
        matchedTokens = g.matchedTokens;
      } else if (session.drillType === 'context_locator') {
        const g = gradeContextLocator(item, cleanResp, result);
        outcome = g.outcome;
        matchedTokens = g.matchedTokens;
      } else {
        const g = gradeOptionlessResponse({ canAutoGrade: item.canAutoGrade, expectedKeywords: item.expectedKeywords, meaningZh: item.targetSense || item.expectedAnswer }, cleanResp, result);
        outcome = g.outcome;
        if (g.matchedKeyword) matchedTokens = [g.matchedKeyword];
      }
    }

    const matched = outcome === 'firstTryHit';
    const targetSense = item.targetSense || item.expectedAnswer || '';
    const targetClue = item.targetClue || item.expectedCue || buildNonSpoilingContextHint(item.sourceSentenceEn || item.promptText, item.word, item.pos, item.collocation);
    let feedbackText = '';
    if (outcome === 'firstTryHit') {
      feedbackText = session.drillType === 'context_locator'
        ? `命中语境线索（${matchedTokens.join(' / ') || '有效信号词'}）！目标义：${targetSense}`
        : session.drillType === 'collocation_cloze'
          ? `拼写准确（${item.word}）！目标义：${targetSense}`
          : `命中目标义项！参考义：${targetSense}`;
    } else if (outcome === 'firstTryMiss') {
      feedbackText = session.drillType === 'collocation_cloze'
        ? `参考词形为「${item.word}」（${targetSense}）。`
        : session.drillType === 'context_locator'
          ? `未命中句中核心信号词；参考线索：${(item.expectedClueTokens || []).slice(0, 4).join(' / ') || targetClue}`
          : `参考义项：${targetSense}；语境线索：${targetClue}`;
    } else if (outcome === 'pending_review') {
      feedbackText = `已记为「待核」：请对照参考义「${targetSense}」与语境线索「${targetClue}」自核。`;
    } else {
      feedbackText = `已跳过本条。参考义：${targetSense}。`;
    }

    const feedbackObj = {
      eventId: evId,
      itemIndex: idx,
      drillType: session.drillType,
      wordId: item.wordId,
      word: item.word,
      senseId: item.senseId,
      outcome,
      outcomeLabel: OUTCOME_LABELS[outcome] || outcome,
      matched,
      matchedTokens,
      feedback: feedbackText,
      targetSense,
      targetClue,
      sentenceZh: item.sentenceZh || '',
      collocation: item.collocation || '',
      responseText: cleanResp,
    };

    nextAnswers.push({
      eventId: evId,
      itemIndex: idx,
      drillType: session.drillType,
      wordId: item.wordId,
      word: item.word,
      senseId: item.senseId,
      outcome,
      matched,
      feedback: feedbackText,
      targetSense,
      targetClue,
      responseText: cleanResp,
      at,
    });
    const nextStats = {
      sentence_sense: { hit: 0, miss: 0, pending: 0, skipped: 0 },
      context_locator: { hit: 0, miss: 0, pending: 0, skipped: 0 },
      collocation_cloze: { hit: 0, miss: 0, pending: 0, skipped: 0 },
    };
    for (const a of nextAnswers) {
      const b = nextStats[a.drillType];
      if (!b) continue;
      if (a.outcome === 'firstTryHit') b.hit++;
      else if (a.outcome === 'firstTryMiss') b.miss++;
      else if (a.outcome === 'pending_review') b.pending++;
      else if (a.outcome === 'skipped') b.skipped++;
    }
    const nextPos = Math.min(session.items.length, Math.max(session.pos, idx + 1));
    const finished = nextPos >= session.items.length;

    return {
      ...session,
      answers: nextAnswers,
      lastFeedback: feedbackObj,
      statsByType: nextStats,
      pos: nextPos,
      status: finished ? 'completed' : 'active',
      ...(finished ? { completedAt: at } : {}),
    };
  }

  function pauseMicroDrill(session, nowMs = Date.now()) {
    if (!session || typeof session !== 'object' || session.status !== 'active') return session;
    const delta = Math.max(0, Number(nowMs) - Number(session.resumedAt || session.startedAt || nowMs));
    return {
      ...session,
      status: 'paused',
      pausedAt: nowMs,
      elapsedMs: Number(session.elapsedMs || 0) + delta,
    };
  }

  function resumeMicroDrill(session, nowMs = Date.now()) {
    if (!session || typeof session !== 'object' || session.status !== 'paused') return session;
    return {
      ...session,
      status: 'active',
      pausedAt: null,
      resumedAt: nowMs,
    };
  }

  function serializeMicroDrillSession(session) {
    if (!session || typeof session !== 'object' || !session.sessionId || !Array.isArray(session.items)) return null;
    if (session.status === 'completed' || session.status === 'empty') return null;
    return JSON.parse(JSON.stringify({
      sessionId: session.sessionId,
      drillType: session.drillType,
      drillLabel: session.drillLabel,
      maxMinutes: session.maxMinutes,
      optional: true,
      status: session.status === 'active' ? 'paused' : session.status,
      items: session.items,
      pos: Math.max(0, Math.min(session.items.length, Math.trunc(Number(session.pos) || 0))),
      answers: Array.isArray(session.answers) ? session.answers : [],
      lastFeedback: session.lastFeedback || null,
      statsByType: session.statsByType || {
        sentence_sense: { hit: 0, miss: 0, pending: 0, skipped: 0 },
        context_locator: { hit: 0, miss: 0, pending: 0, skipped: 0 },
        collocation_cloze: { hit: 0, miss: 0, pending: 0, skipped: 0 },
      },
      startedAt: Number(session.startedAt || 0),
      resumedAt: Number(session.resumedAt || 0),
      pausedAt: Number(session.pausedAt || Date.now()),
      elapsedMs: Math.max(0, Number(session.elapsedMs || 0)),
      excludedFluentCount: Math.max(0, Number(session.excludedFluentCount || 0)),
    }));
  }

  function restoreMicroDrillSession(snapshot) {
    if (!snapshot || typeof snapshot !== 'object' || !snapshot.sessionId || !Array.isArray(snapshot.items) || !snapshot.items.length) {
      return null;
    }
    if (!DRILL_TYPES[snapshot.drillType]) return null;
    const pos = Math.max(0, Math.min(snapshot.items.length, Math.trunc(Number(snapshot.pos) || 0)));
    if (pos >= snapshot.items.length || snapshot.status === 'completed') return null;
    return {
      ...snapshot,
      pos,
      status: snapshot.status === 'active' ? 'paused' : (snapshot.status || 'paused'),
      answers: Array.isArray(snapshot.answers) ? snapshot.answers.map(a => ({ ...a })) : [],
      items: snapshot.items.map(it => ({ ...it })),
    };
  }

  // ---- F: Adjustable Time-Budgeted Session Planner (5 / 10 / 20 / 30 min) ----
  // Merges due same-word/same-sense verifications into ONE single slot (ZERO duplicate slots, ZERO double time deduction!).
  function planBudgetedSession(params = {}) {
    const p = params && typeof params === 'object' ? params : {};
    const budgetMinutes = Math.max(1, Math.min(60, Math.trunc(Number(p.budgetMinutes) || 20)));
    const budgetSec = Math.min(budgetMinutes * 60, Math.max(1, Math.floor(Number(p.maxSeconds) || budgetMinutes * 60)));
    const paceSecPerReview = Math.max(10, Number(p.paceSecPerReview) || 22);
    const paceSecPerNew = Math.max(15, Number(p.paceSecPerNew) || 38);
    const nowMs = Number.isFinite(Number(p.nowMs)) ? Number(p.nowMs) : Date.now();
    const todayYmd = beijingYmd(nowMs);

    const q = p.queue && typeof p.queue === 'object' ? p.queue : {};
    const retryIds = (Array.isArray(q.retry) ? q.retry : []).map(x => (typeof x === 'object' ? String(x.id) : String(x)));
    const reviewIds = (Array.isArray(q.selected) ? q.selected : []).map(x => (typeof x === 'object' ? String(x.id) : String(x)));
    const queuedNewIds = (Array.isArray(q.queued) ? q.queued : []).map(x => (typeof x === 'object' ? String(x.id) : String(x)));
    const freshNewIds = (Array.isArray(q.fresh) ? q.fresh : []).map(String);

    const dueReviewIds = [...new Set([...retryIds, ...reviewIds])].filter(Boolean);
    const allNewIds = [...new Set([...queuedNewIds, ...freshNewIds])].filter(id => id && !dueReviewIds.includes(id));

    // Index due verification items by wordId
    const vqObj = p.verifyQueue && typeof p.verifyQueue === 'object' ? p.verifyQueue : {};
    const dueVerifyByWord = new Map();
    for (const item of Object.values(vqObj)) {
      if (!item || typeof item !== 'object') continue;
      if (item.status !== 'pending' && item.status !== 'due') continue;
      if (item.dueDateYmd && item.dueDateYmd > todayYmd) continue;
      const wid = String(item.wordId || '');
      if (!wid) continue;
      if (p.eligibleVerifyKeys && !p.eligibleVerifyKeys.has(item.queueKey)) continue;
      if (!dueVerifyByWord.has(wid)) dueVerifyByWord.set(wid, item);
    }

    const slots = [];
    const seenWordIds = new Set();
    let usedSec = 0;
    let dueReviewsIncluded = 0;
    let mergedVerifications = 0;
    let standaloneVerifications = 0;
    let newWordsIncluded = 0;

    // 1. Due reviews FIRST (merging any due verification for the same word into ONE single slot!)
    for (const wid of dueReviewIds) {
      if (usedSec + paceSecPerReview > budgetSec && slots.length > 0) break;
      const vItem = dueVerifyByWord.get(wid) || null;
      slots.push({
        slotId: `slot:${wid}`,
        wordId: wid,
        slotType: vItem ? 'review_with_verify' : 'review',
        mergedVerify: Boolean(vItem),
        senseId: vItem ? vItem.senseId : null,
        verifyStage: vItem ? vItem.stage : null,
        verifyQueueKey: vItem ? vItem.queueKey : null,
        estimatedSec: paceSecPerReview,
      });
      seenWordIds.add(wid);
      usedSec += paceSecPerReview;
      dueReviewsIncluded++;
      if (vItem) mergedVerifications++;
    }

    // 2. Remaining standalone due verifications (words NOT already in dueReviews) — capped within budget
    for (const [wid, vItem] of dueVerifyByWord.entries()) {
      if (seenWordIds.has(wid)) continue;
      if (usedSec + paceSecPerReview > budgetSec) break;
      slots.push({
        slotId: `slot:${wid}`,
        wordId: wid,
        slotType: 'verify_only',
        mergedVerify: false,
        senseId: vItem.senseId,
        verifyStage: vItem.stage,
        verifyQueueKey: vItem.queueKey,
        estimatedSec: paceSecPerReview,
      });
      seenWordIds.add(wid);
      usedSec += paceSecPerReview;
      standaloneVerifications++;
    }

    // 3. Fill remaining budget with new words (short time automatically trims new words FIRST!)
    for (const wid of allNewIds) {
      if (seenWordIds.has(wid)) continue;
      if (usedSec + paceSecPerNew > budgetSec) break;
      slots.push({
        slotId: `slot:${wid}`,
        wordId: wid,
        slotType: 'new',
        mergedVerify: false,
        senseId: null,
        verifyStage: null,
        verifyQueueKey: null,
        estimatedSec: paceSecPerNew,
      });
      seenWordIds.add(wid);
      usedSec += paceSecPerNew;
      newWordsIncluded++;
    }

    return {
      sessionId: `bs:${budgetMinutes}m:${nowMs}`,
      budgetMinutes,
      budgetSec,
      estimatedTotalSec: usedSec,
      slots,
      counts: {
        dueReviews: dueReviewsIncluded,
        mergedVerifications,
        standaloneVerifications,
        newWords: newWordsIncluded,
        trimmedReviews: Math.max(0, dueReviewIds.length - dueReviewsIncluded),
        trimmedNewWords: Math.max(0, allNewIds.length - newWordsIncluded),
        totalSlots: slots.length,
      },
      duplicateSlotCount: 0,
      extraTimeDeductedSec: 0,
    };
  }

  function wrapUpAtBudgetLimit(session, completedSlotIds = []) {
    const slots = Array.isArray(session?.slots) ? session.slots : [];
    const doneSet = new Set((Array.isArray(completedSlotIds) ? completedSlotIds : []).map(String));
    const completed = [];
    const remaining = [];
    for (const s of slots) {
      if (doneSet.has(String(s.slotId)) || doneSet.has(String(s.wordId))) completed.push(s);
      else remaining.push(s);
    }
    return {
      completedCount: completed.length,
      remainingCount: remaining.length,
      remainingWordIds: remaining.map(s => s.wordId),
      markedWrongCount: 0,
      shiftedToMealsOrFinals: false,
      summary: remaining.length > 0
        ? `已按时间预算完成 ${completed.length} 项；剩余 ${remaining.length} 项已平静保留，不记错，也不会挤占餐休或期末时段。`
        : `本轮 ${completed.length} 项已全部按预算完成。`,
    };
  }

  function buildTopActionableCard(metrics, cohort) {
    const cohortItems = Array.isArray(cohort?.items) ? cohort.items : [];
    if (cohortItems.length > 0) {
      const rec = Math.min(3, cohortItems.length);
      return {
        tone: 'action',
        title: '今日隔日验证建议',
        headline: `今天有 ${cohortItems.length} 个词需要隔日验证，先做 ${rec} 个`,
        count: cohortItems.length,
        recommendedCount: rec,
        action: 'start_day1_verify',
        buttonLabel: `先做 ${rec} 个隔日验证`,
        targetIds: cohortItems.slice(0, rec).map(x => x.wordId),
        skippable: true,
      };
    }
    const promoted = Number(metrics?.sameDayPromoted1To2?.count || 0);
    const hardCount = Number(metrics?.hardShareG2?.numerator || 0);
    if (promoted > 0 || hardCount >= 3) {
      const n = Math.min(5, Math.max(3, promoted || hardCount));
      return {
        tone: 'tip',
        title: '3 分钟微练建议（可选）',
        headline: `近期有 ${promoted || hardCount} 个费力或同日重练词，可随时做一组 ${n} 词短句判义`,
        count: promoted || hardCount,
        recommendedCount: Math.min(3, n),
        action: 'start_micro_drill',
        buttonLabel: '做 3 分钟短句微练',
        targetIds: (metrics?.sameDayPromoted1To2?.words || []).slice(0, n),
        skippable: true,
      };
    }
    return {
      tone: 'calm',
      title: '词汇记忆节奏稳健',
      headline: '当前没有积压的隔日验证词，按今日时间预算正常背词即可。',
      count: 0,
      recommendedCount: 0,
      action: 'start_budget_session',
      buttonLabel: '开始今日背词',
      targetIds: [],
      skippable: true,
    };
  }

  function listSenseBankWords() {
    return Object.keys(SENSE_BANK).sort();
  }

  return {
    RATING_SCHEMA_VERSION,
    V430_RATING_SCHEMA_CUTOFF_MS,
    GRADES_V2,
    LEGACY_GRADES_V1,
    OUTCOME_LABELS,
    ZERO_SAMPLE_TEXT,
    BUDGET_PRESETS,
    DRILL_TYPES,
    SENSE_BANK,
    SENSE_BY_ID,
    focusExample,
    hasReviewedContext: word => contextRows.has(normWord(word)) || Boolean(examRow(normWord(word))),
    listSenseBankWords,
    resolveRatingSchemaVersion,
    extractChineseKeywords,
    extractEnglishClueTokens,
    buildNonSpoilingContextHint,
    resolveSensesForWord,
    analyzeFourGradeMetrics,
    buildVerificationCohort,
    getSingleSensePrompt,
    gradeOptionlessResponse,
    recordVerificationAttempt,
    confirmPendingVerification,
    createMicroDrillSession,
    answerMicroDrill,
    pauseMicroDrill,
    resumeMicroDrill,
    serializeMicroDrillSession,
    restoreMicroDrillSession,
    planBudgetedSession,
    wrapUpAtBudgetLimit,
    buildTopActionableCard,
  };
})();

if (typeof window !== 'undefined') window.VocabVerifyEngine = VocabVerifyEngine;
if (typeof globalThis !== 'undefined') globalThis.VocabVerifyEngine = VocabVerifyEngine;
if (typeof module !== 'undefined') module.exports = VocabVerifyEngine;
