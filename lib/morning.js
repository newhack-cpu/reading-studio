'use strict';
window.Morning=(()=>{
const notes={"I suggest taking an earlier train.": ["suggest", "suggest taking an earlier train", "建议乘坐早一点的火车", "主语I，谓语suggest，taking引出的动名词短语作宾语，earlier修饰train。"], "Doctors suggest getting more sleep.": ["suggest", "suggest getting more sleep", "建议多睡一会儿", "主语Doctors，谓语suggest，getting more sleep作宾语，more修饰sleep。"], "What changes would you suggest?": ["suggest", "What changes would you suggest", "你会建议做哪些改动", "主语you，谓语would suggest，助动词would前置，宾语What changes移至句首。"], "May I use your phone?": ["use", "use your phone", "用一下你的手机", "主语I，谓语may use，May前置表示请求许可，your修饰宾语中心词phone。"], "Farmers use drones to inspect crops.": ["use", "use drones to inspect crops", "用无人机查看庄稼", "主语Farmers，谓语use，宾语drones，to inspect crops作目的状语。"], "We use surveys to measure satisfaction.": ["use", "use surveys to measure satisfaction", "用问卷调查满意度", "主语We，谓语use，宾语surveys，to measure satisfaction说明调查目的。"], "Children collect shells along the beach.": ["collect", "collect shells", "收集贝壳", "主语Children，谓语collect，宾语shells，along the beach作地点状语。"], "Researchers collect data through interviews.": ["collect", "collect data through interviews", "通过访谈收集数据", "主语Researchers，谓语collect，宾语data，through引出收集数据的方式。"], "Volunteers collect blankets for homeless families.": ["collect", "collect blankets for homeless families", "为无家可归的家庭募集毛毯", "主语Volunteers，谓语collect，宾语blankets，for引出受益对象。"], "The students presented their designs to the whole class.": ["present", "presented their designs to the whole class", "向全班展示了自己的设计", "主语The students，谓语presented，宾语their designs，to引出展示给谁看。"], "Researchers presented their findings at an international conference.": ["present", "presented their findings", "展示了研究成果", "主语Researchers，谓语presented，宾语their findings，at引出展示成果的场合。"], "The museum presents local history through photographs and personal letters.": ["present", "presents local history", "呈现当地历史", "主语The museum，谓语presents，宾语local history，through引出展示手段。"], "We filled our bottles at a mountain spring.": ["spring", "at a mountain spring", "在一处山泉旁", "主语We，谓语filled，宾语our bottles，at引出地点，mountain修饰spring。"], "A clear spring flows from the rocks above the village.": ["spring", "A clear spring", "一股清泉", "主语A clear spring，谓语flows，from引出源头，above the village修饰rocks。"], "The hikers followed a narrow path to a natural spring.": ["spring", "to a natural spring", "通往一处天然泉眼", "主语The hikers，谓语followed，宾语a narrow path，to引出小路通往的地点。"], "The study involved three hundred students.": ["study", "The study involved", "这项研究涉及", "主语The study，谓语involved，宾语是three hundred students，数词说明人数。"], "We funded a study on sleep.": ["study", "a study on sleep", "一项关于睡眠的研究", "主语We，谓语funded，宾语中心词是study，on sleep作后置定语说明研究主题。"], "A recent study challenges that view.": ["study", "A recent study", "近期的一项研究", "主语A recent study，谓语challenges，宾语that view，recent修饰study。"], "The result surprised us all.": ["result", "The result surprised us all", "这个结果让我们都很意外", "主语The result，谓语surprised，宾语us，all强调我们每个人都感到意外。"], "Please record the result immediately.": ["result", "record the result", "记下结果", "祈使句省略主语you，谓语record，宾语the result，immediately作时间状语。"], "Neither team could reproduce the result.": ["result", "reproduce the result", "重现这一结果", "主语Neither team，谓语could reproduce，宾语the result，Neither否定双方。"], "Regulators issued formal guidelines on labeling recycled packaging.": ["issue", "issued formal guidelines", "发布了正式指南", "主语Regulators，谓语issued，宾语中心词是guidelines，on引出指南涉及的事项。"], "Weather offices issued a coastal gale alert three hours before landfall.": ["issue", "issued a coastal gale alert", "发布了沿海大风预警", "主语Weather offices，谓语issued，宾语中心词是alert，句末时间状语说明提前多久发布。"], "The municipality issued green bonds to finance tram upgrades.": ["issue", "issued green bonds", "发行了绿色债券", "主语The municipality，谓语issued，宾语green bonds，to引出的不定式说明发债目的。"], "We plan to increase production.": ["increase", "increase production", "增加产量", "主语We，谓语plan，to increase production作宾语，production是increase的宾语。"], "Exercise can increase your appetite.": ["increase", "increase your appetite", "增进你的食欲", "主语Exercise，谓语can increase，宾语your appetite，can表示可能产生的作用。"], "Wider roads may increase traffic.": ["increase", "increase traffic", "增加车流量", "主语Wider roads，谓语may increase，宾语traffic，Wider修饰roads，may表示可能。"], "These rooms meet our needs.": ["meet", "meet our needs", "满足我们的需要", "主语These rooms，谓语meet，宾语our needs，our说明是谁的需要。"], "All toys must meet safety standards.": ["meet", "meet safety standards", "符合安全标准", "主语All toys，谓语must meet，宾语safety standards，must表示强制要求。"], "Farms struggle to meet rising demand.": ["meet", "meet rising demand", "满足日益增长的需求", "主语Farms，谓语struggle，to meet说明努力做的事，rising作定语修饰demand。"], "Please consider my offer carefully.": ["consider", "consider my offer carefully", "仔细考虑我的提议", "祈使句省略主语you，谓语consider，宾语my offer，carefully作方式状语。"], "We should consider moving closer.": ["consider", "consider moving closer", "考虑搬得近一些", "主语We，谓语should consider，moving closer作宾语，closer说明搬得更近。"], "Did you consider any other options?": ["consider", "consider any other options", "考虑其他选择", "主语you，谓语由前置的Did和原形consider构成，宾语是any other options。"], "We make bread every Sunday.": ["make", "make bread", "做面包", "主语We，谓语make，宾语bread，every Sunday作时间状语，表示每周重复的动作。"], "These machines make glass bottles.": ["make", "make glass bottles", "制造玻璃瓶", "主语These machines，谓语make，宾语glass bottles，glass作定语说明瓶子的材质。"], "Children make masks from old newspapers.": ["make", "make masks from old newspapers", "用旧报纸制作面具", "主语Children，谓语make，宾语masks，from old newspapers说明制作原料。"], "We give books to local schools.": ["give", "give books to local schools", "给当地学校赠书", "主语We，谓语give，宾语books，to引出受赠方，local修饰schools。"], "Friends often give flowers on birthdays.": ["give", "give flowers", "送花", "主语Friends，谓语give，宾语flowers，often表示频率，on birthdays说明送花场合。"], "Some graduates give money to their universities.": ["give", "give money to their universities", "给母校捐款", "主语Some graduates，谓语give，宾语money，to引出受赠方，their指这些毕业生。"], "How much did you spend?": ["spend", "How much did you spend", "你花了多少钱", "主语you，谓语由前置的did和原形spend构成，How much作宾语，询问金额。"], "We spend less on rent now.": ["spend", "spend less on rent", "花在房租上的钱更少", "主语We，谓语spend，less作宾语表示更少的钱，on rent说明花费项目，now表示现在。"], "They spend millions on new equipment.": ["spend", "spend millions on new equipment", "花费数百万购置新设备", "主语They，谓语spend，millions作宾语表示金额，on引出钱的用途。"], "How long will this take?": ["take", "How long will this take", "这要花多长时间", "主语this，谓语will take，will移至主语前，How long询问所需时长。"], "Repairs could take several days.": ["take", "take several days", "花上好几天", "主语Repairs，谓语could take，several days作宾语表示时长，could表示可能。"], "Interviews rarely take a full hour.": ["take", "take a full hour", "花整整一小时", "主语Interviews，谓语take，宾语a full hour，rarely表示频率低，full强调足足一小时。"], "I doubt his latest claim.": ["claim", "his latest claim", "他最近的说法", "主语I，谓语doubt，宾语his latest claim，his说明说法出自谁，latest表示最近提出的。"], "The evidence supports her claim.": ["claim", "supports her claim", "支持她的说法", "主语The evidence，谓语supports，宾语her claim，her说明提出这一说法的人。"], "Independent tests disproved the manufacturer's claim.": ["claim", "disproved the manufacturer's claim", "推翻了厂商的说法", "主语Independent tests，谓语disproved，宾语中心词是claim，所有格说明说法来自厂商。"], "Trees provide shade in summer.": ["provide", "provide shade", "提供阴凉", "主语Trees，谓语provide，宾语shade，in summer作时间状语。"], "Schools provide students with free meals.": ["provide", "provide students with free meals", "为学生提供免费餐食", "主语Schools，谓语provide，宾语students，with引出所提供的餐食，free修饰meals。"], "These findings provide evidence of pollution.": ["provide", "provide evidence of pollution", "提供污染的证据", "主语These findings，谓语provide，宾语中心词是evidence，of pollution说明证据的内容。"], "These plants need more light.": ["need", "need more light", "需要更多光照", "主语These plants，谓语need，宾语more light，more修饰不可数名词light。"], "You'll need a valid passport.": ["need", "need a valid passport", "需要一本有效护照", "主语You，谓语will need，'ll是will的缩写，valid修饰宾语中心词passport。"], "We need time to assess the damage.": ["need", "need time to assess the damage", "需要时间评估损失", "主语We，谓语need，宾语time，to assess the damage说明需要时间做什么。"], "We expect rain this afternoon.": ["expect", "expect rain this afternoon", "预计今天下午会下雨", "主语We，谓语expect，宾语rain，this afternoon说明预计下雨的时间。"], "When do you expect to arrive?": ["expect", "expect to arrive", "预计到达", "主语you，谓语由前置的do和原形expect构成，to arrive作宾语，When询问到达时间。"], "Analysts expect sales to double.": ["expect", "expect sales to double", "预计销量将翻番", "主语Analysts，谓语expect，宾语sales，to double作宾语补足语，说明销量将如何变化。"], "We should leave before dark.": ["leave", "leave before dark", "在天黑前离开", "主语We，谓语should leave，leave在此不及物，before dark作时间状语。"], "Please leave the room quietly.": ["leave", "leave the room quietly", "安静地离开房间", "祈使句省略主语you，谓语leave，宾语the room，quietly作方式状语。"], "Many graduates leave home for work.": ["leave", "leave home for work", "离家外出工作", "主语Many graduates，谓语leave，宾语home，for work说明离家的目的。"], "Never approach a wild bear.": ["approach", "approach a wild bear", "靠近野熊", "祈使句省略主语 you，谓语 approach，宾语 a wild bear，Never 加强否定。"], "Trains slow down as they approach stations.": ["approach", "approach stations", "接近车站", "主句是 Trains slow down，as 引出时间从句，they 指列车，approach 后直接接宾语。"], "We watched the ferry approach the pier.": ["approach", "the ferry approach the pier", "渡船驶近码头", "主干是 We watched the ferry，approach the pier 是省略 to 的不定式，作宾补。"], "Expanding commuter rail lines directly addresses morning highway congestion.": ["address", "directly addresses morning highway congestion", "直接应对早高峰高速公路拥堵问题", "扩建铁路线的动名词短语作主语，谓语 addresses，directly 修饰谓语，宾语是拥堵问题。"], "The revised policy fails to address the shortage of rural pediatricians.": ["address", "address the shortage of rural pediatricians", "解决农村儿科医生短缺问题", "主语是修订后的政策，谓语 fails，to address 短语补足其意思，of 短语说明缺少哪类医生。"], "Early intervention can address learning gaps before they widen.": ["address", "can address learning gaps", "可以应对学习差距问题", "主语是早期干预，谓语 can address，宾语是学习差距，before 从句中的 they 指这些差距。"], "The witness gave a detailed account of the accident.": ["account", "gave a detailed account of the accident", "详细叙述了事故经过", "主语 The witness，谓语 gave，宾语中心词是 account，detailed 修饰它，of 短语说明叙述内容。"], "Her diary contains a vivid account of life at sea.": ["account", "a vivid account of life at sea", "对海上生活的生动描述", "主语 Her diary，谓语 contains，宾语中心词是 account，vivid 修饰它，at sea 修饰 life。"], "The two survivors gave different accounts of the rescue.": ["account", "gave different accounts of the rescue", "对救援经过作出了不同的叙述", "两名幸存者作主语，谓语 gave，宾语 accounts 用复数，different 表明两人的说法有差异。"], "I noticed a sudden change.": ["change", "a sudden change", "一个突然的变化", "主语 I，谓语 noticed，宾语中心词 change 是可数名词，sudden 修饰它。"], "The change surprised many residents.": ["change", "The change", "这一变化", "主语 The change，谓语 surprised，宾语是 many residents，many 表示居民人数多。"], "Climate change threatens coastal communities.": ["change", "Climate change", "气候变化", "主语 Climate change，谓语 threatens，宾语是沿海社区，Climate 作定语限定变化的种类。"], "You can choose any seat.": ["choose", "choose any seat", "任选一个座位", "主语 You，谓语 can choose，宾语是 any seat，any 表示任意一个。"], "Students choose their own research topics.": ["choose", "choose their own research topics", "自行选择研究课题", "主语 Students，谓语 choose，宾语中心词是 topics，their 指学生，own 强调由自己选。"], "We must choose between two routes.": ["choose", "choose between two routes", "在两条路线中选一条", "主语 We，谓语 must choose，between two routes 是介词短语，限定选择范围。"], "Can you come here tomorrow?": ["come", "come here tomorrow", "明天来这里", "主语 you，谓语由 Can 和 come 构成，Can 提到主语前，here 表地点，tomorrow 表时间。"], "My cousins often come for dinner.": ["come", "come for dinner", "来吃晚饭", "主语 My cousins，谓语 come，often 表频率，for dinner 表来访目的。"], "Visitors come from across the country.": ["come", "come from across the country", "从全国各地赶来", "主语 Visitors，谓语 come，from 引出来源，across the country 表示全国各地。"], "We compare prices before buying.": ["compare", "compare prices", "比较价格", "主干是 We compare prices，before 后接动名词 buying，买东西的人也是 we。"], "Compare your notes with mine.": ["compare", "Compare your notes with mine", "把你的笔记和我的笔记作比较", "祈使句省略主语 you，谓语 Compare，宾语是你的笔记，with 后的 mine 代替 my notes。"], "Researchers compare outcomes across age groups.": ["compare", "compare outcomes across age groups", "比较各年龄组的结果", "主语 Researchers，谓语 compare，宾语 outcomes，across 短语说明比较涉及哪些群体。"], "Snow can cover the entire valley.": ["cover", "cover the entire valley", "覆盖整个山谷", "主语 Snow，谓语 can cover，宾语是 the entire valley，entire 强调覆盖范围之广。"], "Thick clouds cover the mountain peaks.": ["cover", "cover the mountain peaks", "覆盖山峰", "主语 Thick clouds，谓语 cover，宾语是山峰，Thick 修饰 clouds，mountain 修饰 peaks。"], "Forests cover half the country's land.": ["cover", "cover half the country's land", "覆盖该国一半的国土", "主语 Forests，谓语 cover，宾语中 half 表示一半，the country's 修饰 land。"], "Engineers develop tools for surgeons.": ["develop", "develop tools for surgeons", "为外科医生研制工具", "主语 Engineers，谓语 develop，宾语 tools，for surgeons 说明工具的使用对象。"], "We hope to develop better batteries.": ["develop", "develop better batteries", "研制出更好的电池", "主语 We，谓语 hope，后接不定式短语作宾语，better 修饰 develop 的宾语 batteries。"], "The labs jointly develop new vaccines.": ["develop", "jointly develop new vaccines", "联合研制新疫苗", "主语 The labs，谓语 develop，宾语 new vaccines，jointly 修饰谓语，表示共同研制。"], "Prices depend on the season.": ["depend", "depend on the season", "随季节而定", "主语 Prices，谓语 depend，on 引出决定价格的因素，the season 作介词宾语。"], "Our plans depend on the weather.": ["depend", "depend on the weather", "取决于天气", "主语 Our plans，谓语 depend，on the weather 补足谓语的意思，说明计划受什么影响。"], "Results may depend on sample size.": ["depend", "may depend on sample size", "可能取决于样本量", "主语 Results，谓语 may depend，may 表可能性，on 后的 sample size 是影响结果的因素。"], "Tests can determine your blood type.": ["determine", "determine your blood type", "查明你的血型", "主语 Tests，谓语 can determine，宾语中心词是 type，blood 说明类型，your 表所属。"], "Police must determine the cause.": ["determine", "determine the cause", "查明原因", "主语 Police，谓语 must determine，宾语 the cause，must 表示必须查明。"], "Scientists can determine when trees died.": ["determine", "determine when trees died", "查明树木死亡的时间", "主语是科学家，谓语 can determine，when 引导宾语从句，从句主干是 trees died。"], "Can you explain this rule?": ["explain", "explain this rule", "解释这条规则", "主语 you，谓语由 Can 和 explain 构成，Can 提到主语前，this rule 作宾语。"], "Please explain your decision to us.": ["explain", "explain your decision to us", "向我们解释你的决定", "祈使句省略主语 you，谓语 explain，宾语是你的决定，to us 指明向谁解释。"], "These figures help explain the decline.": ["explain", "help explain the decline", "有助于解释降幅", "主语是这些数字，谓语 help，explain 前可省 to，the decline 是 explain 的宾语。"], "Wash your face before bed.": ["face", "Wash your face", "洗脸", "祈使句省略主语 you，谓语 Wash，宾语 your face，before bed 表示洗脸的时间。"], "Rain ran down my face.": ["face", "ran down my face", "顺着我的脸往下淌", "主语 Rain，谓语 ran，down 是介词，my face 作介词宾语，整个介词短语表示流动路径。"], "The scarf hid half her face.": ["face", "half her face", "她的半张脸", "主语 The scarf，谓语 hid，宾语 half her face，half 表示遮住的部分占一半。"], "I can't find my keys.": ["find", "can't find my keys", "找不到我的钥匙", "主语 I，否定谓语 can't find，can't 是 cannot 的缩写，my keys 作宾语。"], "Where did you find this map?": ["find", "find this map", "找到这张地图", "主语 you，谓语由 did 和 find 构成，Where 问地点，did 表过去，find 用原形。"], "Rescuers hope to find more survivors.": ["find", "find more survivors", "找到更多幸存者", "主语 Rescuers，谓语 hope，后接不定式短语作宾语，more 修饰 find 的宾语 survivors。"], "Safety remains our main focus.": ["focus", "our main focus", "我们的工作重点", "主语 Safety，系动词 remains，表语是 our main focus，main 修饰名词 focus。"], "The course has a practical focus.": ["focus", "has a practical focus", "侧重实际应用", "主语 The course，谓语 has，宾语中心词是 focus，practical 说明课程侧重实际应用。"], "The debate shifted its focus to jobs.": ["focus", "shifted its focus to jobs", "把重点转向就业问题", "主语 The debate，谓语 shifted，宾语 its focus，its 指这场辩论，to jobs 表示转向。"], "Trees improve urban air quality.": ["improve", "improve urban air quality", "改善城市空气质量", "主语 Trees，谓语 improve，宾语中心词是 quality，urban 限定所说的空气质量属于城市环境。"], "We hope to improve working conditions.": ["improve", "improve working conditions", "改善工作条件", "主语 We，谓语 hope，后接不定式短语作宾语，working conditions 是 improve 的宾语。"], "Better lighting can improve road safety.": ["improve", "improve road safety", "提高道路安全性", "主语 Better lighting，谓语 can improve，宾语 road safety，Better 修饰 lighting。"], "Prices include all local taxes.": ["include", "include all local taxes", "包含全部地方税费", "主语 Prices，谓语 include，宾语中心词是 taxes，local 限定税费种类，all 表示全部。"], "Activities include hiking and swimming.": ["include", "include hiking and swimming", "包括徒步和游泳", "主语 Activities，谓语 include，hiking 和 swimming 是由 and 连接的两个动名词，并列作宾语。"], "My duties include training new staff.": ["include", "include training new staff", "包括培训新员工", "主语 My duties，谓语 include，动名词短语作宾语，其中 new staff 是 training 的宾语。"], "Please keep the door closed.": ["keep", "keep the door closed", "让门保持关闭", "祈使句省略主语 you，谓语 keep，宾语 the door，closed 作宾补，说明门保持的状态。"], "How do you keep fit?": ["keep", "keep fit", "保持健康", "主语 you，谓语由 do 和 keep 构成，keep 作系动词，fit 作表语，How 询问方式。"], "Thick walls keep the house cool.": ["keep", "keep the house cool", "使屋内保持凉爽", "主语 Thick walls，谓语 keep，宾语 the house，形容词 cool 作宾补，说明屋内的状态。"], "I want to learn to swim.": ["learn", "learn to swim", "学会游泳", "主语 I，谓语 want，to learn 短语作宾语，其中 to swim 说明要学会的技能。"], "Children learn new words through play.": ["learn", "learn new words through play", "通过游戏学会新词", "主语 Children，谓语 learn，宾语 new words，through play 是介词短语，表示学习方式。"], "Where did you learn this trick?": ["learn", "learn this trick", "学会这招", "主语 you，谓语由 did 和 learn 构成，宾语 this trick，Where 询问学会这招的地点。"], "Haste can lead to mistakes.": ["lead", "lead to mistakes", "导致出错", "主语 Haste，谓语 can lead，to 是介词，后接名词 mistakes，表示匆忙行事可能造成的结果。"], "Delays may lead to higher costs.": ["lead", "lead to higher costs", "导致成本上升", "主语 Delays，谓语 may lead，to 引出结果，比较级 higher 修饰 costs，表示成本更高。"], "Small discoveries sometimes lead to breakthroughs.": ["lead", "lead to breakthroughs", "带来突破", "主语 Small discoveries，谓语 lead，sometimes 表频率，to 后的 breakthroughs 表示结果。"], "Safety concerns figured prominently in our final decision.": ["figure", "figured prominently in our final decision", "在我们的最终决定中起了重要作用", "Safety concerns作主语，figured作谓语，prominently修饰动词，in短语说明范围。"], "Public transport figures prominently in the city's development plans.": ["figure", "figures prominently in the city's development plans", "在该市的发展规划中占有重要地位", "公共交通作主语，谓语figures用第三人称单数，prominently表示作用突出。"], "Local traditions will figure prominently in the festival celebrations.": ["figure", "will figure prominently in the festival celebrations", "将在节庆活动中占据重要地位", "Local traditions作主语，will figure作谓语，in短语指出在哪些活动中发挥作用。"], "We hold meetings every Monday.": ["hold", "hold meetings", "举行会议", "We作主语，hold作谓语，meetings作宾语，every Monday作时间状语。"], "They plan to hold an exhibition.": ["hold", "hold an exhibition", "举办一场展览", "They作主语，plan作谓语，to hold an exhibition是不定式短语，作宾语。"], "The city will hold elections tomorrow.": ["hold", "hold elections", "举行选举", "The city作主语，will hold作谓语，elections作宾语，tomorrow表示时间。"], "We rejected their first offer.": ["offer", "their first offer", "他们的首次报价", "We作主语，rejected作谓语，offer是宾语中心词，their和first分别说明归属和次序。"], "The seller received a higher offer.": ["offer", "a higher offer", "更高的报价", "The seller作主语，received作谓语，a higher offer作宾语，比较级higher修饰报价。"], "Our final offer includes delivery.": ["offer", "Our final offer", "我们的最终报价", "Our final offer作主语，final修饰offer，includes作谓语，delivery作宾语。"], "Can I pay by card?": ["pay", "pay by card", "刷卡付款", "I作主语，can pay作谓语，疑问句中Can提前，by card表示付款方式。"], "We pay rent every month.": ["pay", "pay rent", "交房租", "We作主语，pay作谓语，rent作宾语，every month说明交租频率。"], "Customers pay extra for faster delivery.": ["pay", "pay extra for faster delivery", "为加急配送额外付费", "Customers作主语，pay作谓语，extra表示多付，for短语说明为哪项服务付费。"], "Robots perform many routine tasks.": ["perform", "perform many routine tasks", "执行许多常规任务", "Robots作主语，perform作谓语，tasks是宾语中心词，many表数量，routine表性质。"], "Nurses perform regular safety checks.": ["perform", "perform regular safety checks", "定期进行安全检查", "Nurses作主语，perform作谓语，checks是宾语中心词，regular说明检查有规律地进行。"], "Computers perform complex calculations rapidly.": ["perform", "perform complex calculations", "进行复杂运算", "Computers作主语，perform作谓语，complex修饰宾语calculations，rapidly表速度。"], "This place feels like home.": ["place", "This place", "这个地方", "This place作主语，feels是系动词，like home作表语，说明这个地方给人的感觉。"], "Find a quiet place to study.": ["place", "a quiet place to study", "一个适合学习的安静地方", "祈使句省略主语you，Find作谓语，place是宾语中心词，quiet和to study分别作前置、后置定语。"], "The park became our meeting place.": ["place", "our meeting place", "我们碰面的地方", "The park作主语，became是系动词，our meeting place作表语，meeting说明场所用途。"], "Their plan includes a backup route.": ["plan", "Their plan", "他们的计划", "Their plan作主语，includes作谓语，a backup route作宾语，backup修饰route。"], "The committee approved our research plan.": ["plan", "our research plan", "我们的研究计划", "The committee作主语，approved作谓语，our research plan作宾语，research说明计划内容。"], "Bad weather disrupted their rescue plan.": ["plan", "their rescue plan", "他们的救援计划", "Bad weather作主语，disrupted作谓语，their rescue plan作宾语，rescue说明计划用途。"], "Can you play the violin?": ["play", "play the violin", "拉小提琴", "you作主语，can play作谓语，疑问句中Can提前，the violin作宾语。"], "I play drums in a band.": ["play", "play drums", "打鼓", "I作主语，play作谓语，drums作宾语，in a band说明在什么团体中演奏。"], "She learned to play the harp.": ["play", "play the harp", "弹奏竖琴", "She作主语，learned作谓语，to play the harp作宾语，其中the harp是play的宾语。"], "You missed the main point.": ["point", "the main point", "最重要的一点", "You作主语，missed作谓语，the main point作宾语，main修饰point，突出其重要性。"], "Let me stress one point.": ["point", "stress one point", "强调一个要点", "祈使句省略主语you，Let作谓语，me作宾语，stress one point是省略to的不定式短语，作宾补。"], "Her summary captured every key point.": ["point", "every key point", "每一个要点", "Her summary作主语，captured作谓语，every key point作宾语，every强调逐一涵盖。"], "The store may raise prices.": ["raise", "raise prices", "提高价格", "The store作主语，may raise作谓语，may表示可能性，prices作宾语。"], "Schools aim to raise reading standards.": ["raise", "raise reading standards", "提高阅读水平", "Schools作主语，aim作谓语，to raise引出目标，reading修饰raise的宾语standards。"], "Better equipment could raise factory output.": ["raise", "raise factory output", "提高工厂产量", "Better equipment作主语，could raise作谓语，factory output作宾语，factory修饰output。"], "We should reach home by noon.": ["reach", "reach home", "到家", "We作主语，should reach作谓语，home表示目的地，by noon表示最迟到中午。"], "Can this van reach the village?": ["reach", "reach the village", "抵达村庄", "this van作主语，can reach作谓语，疑问句中Can提前，the village直接作宾语。"], "Few hikers reach the summit.": ["reach", "reach the summit", "登顶", "Few hikers作主语，Few表示人数很少，reach作谓语，the summit作宾语。"], "Buses help reduce traffic congestion.": ["reduce", "reduce traffic congestion", "减少交通拥堵", "Buses作主语，help作谓语，reduce前省略了to，traffic congestion是reduce的宾语。"], "We must reduce food waste.": ["reduce", "reduce food waste", "减少食物浪费", "We作主语，must reduce作谓语，must表示必须，food修饰宾语中心词waste。"], "Better insulation can reduce energy use.": ["reduce", "reduce energy use", "减少能耗", "Better insulation作主语，can reduce作谓语，energy use作宾语，energy修饰use。"], "Please remain calm during the flight.": ["remain", "remain calm", "保持冷静", "祈使句省略主语you，remain是系动词，calm作表语，during the flight作时间状语。"], "The doors remain open until noon.": ["remain", "remain open", "保持开启状态", "The doors作主语，remain是系动词，open作表语，until noon说明开放状态持续到何时。"], "Several important questions remain unanswered.": ["remain", "remain unanswered", "仍未得到解答", "主语中心词是questions，important修饰它，remain是系动词，unanswered作表语，说明问题的状态。"], "These plants require little water.": ["require", "require little water", "只需要少量水", "These plants作主语，require作谓语，little water作宾语，little表示所需水量很少。"], "Some repairs require special tools.": ["require", "require special tools", "需要专用工具", "Some repairs作主语，require作谓语，special tools作宾语，special修饰tools。"], "Complex problems often require creative solutions.": ["require", "require creative solutions", "需要创新的解决方案", "Complex problems作主语，require作谓语，often表示频率，creative修饰宾语中心词solutions。"], "Please return my umbrella tomorrow.": ["return", "return my umbrella", "归还我的伞", "祈使句省略主语you，return作谓语，my umbrella作宾语，tomorrow作时间状语。"], "Students must return all library books.": ["return", "return all library books", "归还所有从图书馆借的书", "Students作主语，must return作谓语，books是宾语中心词，all限定范围，library说明书的来源。"], "Where can I return this equipment?": ["return", "return this equipment", "归还这套设备", "I作主语，can return作谓语，this equipment作宾语，Where询问归还地点。"], "My parents run a bakery.": ["run", "run a bakery", "经营一家面包店", "My parents作主语，run作谓语，a bakery作宾语，表示经营的对象。"], "Who will run the family business?": ["run", "run the family business", "经营这家家族企业", "Who作主语，will run作谓语，the family business作宾语，family修饰business。"], "They run the farm as a cooperative.": ["run", "run the farm as a cooperative", "以合作社形式经营农场", "They作主语，run作谓语，the farm作宾语，as a cooperative说明农场的经营形式。"], "Set the alarm for six.": ["set", "Set the alarm for six", "把闹钟定在六点", "祈使句省略主语you，Set作谓语，the alarm作宾语，for six说明设定的响铃时间。"], "How do I set a password?": ["set", "set a password", "设置密码", "I作主语，谓语动词是set，助动词do提前构成疑问句，a password作宾语，How询问方法。"], "You can set a spending limit.": ["set", "set a spending limit", "设置消费上限", "You作主语，can set作谓语，a spending limit作宾语，spending说明限制的是哪项支出。"], "Show me your new drawings.": ["show", "Show me your new drawings", "给我看看你的新画", "祈使句省略主语you，Show作谓语，me作间接宾语，your new drawings作直接宾语。"], "Can you show us the samples?": ["show", "show us the samples", "给我们看看样品", "you作主语，can show作谓语，疑问句中Can提前，us作间接宾语，the samples作直接宾语。"], "Galleries often show work by local artists.": ["show", "show work by local artists", "展出本地艺术家的作品", "Galleries作主语，show作谓语，often表频率，work作宾语，by短语后置修饰work，指出作者。"], "Most parents support the proposal.": ["support", "support the proposal", "支持这项提议", "Most parents作主语，Most表示大多数，support作谓语，the proposal作宾语。"], "We support equal pay for women.": ["support", "support equal pay for women", "支持女性同工同酬", "We作主语，support作谓语，pay是宾语中心词，equal修饰pay，for women指出受益群体。"], "Several unions support the new policy.": ["support", "support the new policy", "支持这项新政策", "Several unions作主语，Several表示几个，support作谓语，the new policy作宾语。"], "Turn left at the bridge.": ["turn", "Turn left", "向左转", "祈使句省略主语you，Turn作谓语，left表示方向，at the bridge说明转弯地点。"], "Cars must turn right here.": ["turn", "turn right", "向右转", "Cars作主语，must turn作谓语，must表示必须，right表示方向，here说明地点。"], "We should turn before the tunnel.": ["turn", "turn before the tunnel", "在进入隧道前转弯", "We作主语，should turn作谓语，before the tunnel说明转弯位置在隧道入口之前。"]},local=window.WinterPrivateIndex||null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ymd=(n=Date.now())=>new Date(n+28800000).toISOString().slice(0,10);
const stages=['exposure','day1','day7'],sn=['初学','隔日','第七天'],labels=['旧词回忆','词块搭配','短句精读','遮住复述'];
const profiles={15:[6,4,3,2],30:[10,10,7,3]};
let env,dlg,bag,s,stamp=0,visible=false,last=null,running=false,warn='',guess='',spoken=false,info=null,clockId,phase=0;
const dayKey=()=> 'morning443.'+ymd();
const button=(k,t,z='')=>'<button type="button" data-mr="'+k+'" class="'+z+'">'+esc(t)+'</button>';
function seen(id,stage,sense){
 if(!env||!id||!['day1','day7'].includes(stage))return false;
 const target=String(id),n=stages.indexOf(stage);
 for(const [key,draft] of Object.entries(env.hub()?.drafts||{})){
  if(!key.startsWith('morning443.')||!draft?.text?.includes(target))continue;
  try{const d=JSON.parse(draft.text);if(d.rot?.[target]===n&&d.senses?.[target]===sense)return true}catch{}
 }
 return false;
}
function prefer(index,model){
 if(!local||index?.planVersion===local.planVersion)return index;
 if(index?.visibility==='private' && index?.planVersion && !/^0315-r2-v1(?:\.[0-6])?$/.test(index.planVersion))return index;
 return model.validateCourseIndex(local);
}
let recommended=30;
function banner(activeDay){
 const d=ymd(),today=activeDay||local?.days?.find(x=>x.date===d);
 if(today?.dayType==='rest'||today?.dayType==='finals'&&!today.morningVocabMinutes)return '';
 const min=recommended=today?.morningVocabMinutes||30;
 let record;try{record=JSON.parse(env?.hub()?.drafts?.[dayKey()]?.text||'null')}catch{}
 const caption=record?.done==='timeout'?'时间已到，今天不加量':record?'可从上次停点继续':'先想词义，再看原句';
 return '<aside class="mr-banner"><div><strong>英语晨读　'+min+' 分钟</strong><small>'+caption+'</small></div>'+button('open',record?.done==='timeout'?'查看小结':record?'继续晨读':'进入晨读','prime')+'</aside>';
}
function prepare(){
 if(bag)return;
 const pool=new Set(window.studyDeck.collections.kaoyan.map(String));
 bag=new Map(window.studyDeck.words.filter(w=>pool.has(String(w.id))).map(w=>[String(w.id),w]));
}
function pull(){
 const raw=env.hub().drafts?.[dayKey()];
 let old;try{old=JSON.parse(raw?.text||'null')}catch{}
 if(old?.day===ymd()&&[15,30].includes(old.minutes)&&Array.isArray(old.ids)&&old.ids.length&&old.ids.every(id=>bag.has(id))&&Number.isInteger(old.p)&&old.p>=0&&old.p<4&&Array.isArray(old.spent)&&old.spent.length===4&&old.spent.every(n=>Number.isFinite(n)&&n>=0)&&Number.isInteger(old.i)&&old.i>=0&&old.i<old.ids.length&&old.stats?.length===4)return old;
 return null;
}
function store(){
 if(!s||s.day!==ymd())return;
 s.shown=visible;const h=env.hub();h.drafts||={};
 const k=dayKey(),old=h.drafts[k]||{},txt=JSON.stringify(s);
 if((old.updatedAt||0)>(env.rev||0)&&old.text!==txt){running=false;warn='另一端的进度已更新。请关闭后重新打开，从已合并的记录继续。';return}
 if(txt.length>4000){warn='进度较长，请留在本机继续。';return}
 if(txt===old.text)return;
 env.rev=Math.max(Date.now(),Number(old.updatedAt||0)+1);
 h.drafts[k]={...old,draftKey:k,taskId:k,text:txt,device:env.device(),updatedAt:env.rev};
 if(env.save()===false)warn='保存失败，先保留本页，检查本机空间。';
}
function classify(id,data){
 const ev=data.events||[],e=ev[id],c=data.cards[id]||{},g=Number(e?.g||c.history?.recent?.at(-1)?.g||0);
 if(e?.k==='quiz'&&e.g===1||e?.grader==='objective'&&(e.correct===false||g===1))return '客观错误';
 if(g===1)return '未想起';if(g===2)return '费力';if(data.low.has(id))return '曾低评';
 return c.due&&c.due<=Date.now()?'已到期':c.history?'旧词':'原句练习';
}
function choose(data){
 const rank={'客观错误':0,'未想起':1,'费力':2,'曾低评':3,'已到期':4,'旧词':5,'原句练习':6};
 const order=(a,b)=>rank[classify(a,data)]-rank[classify(b,data)]||(data.cards[a]?.due||0)-(data.cards[b]?.due||0);
 const due=data.due.filter(id=>bag.has(id)).sort(order);
 const weak=Object.keys(data.cards).filter(k=>bag.has(k)).sort(order);
 const featured=Array.from(new Set(Object.values(notes).map(a=>'w:'+a[0]))).filter(k=>bag.has(k));
 let offset=Math.floor((Date.now()+28800000)/86400000)%featured.length;
 const ids=[...new Set([...due,...weak,...featured.slice(offset),...featured.slice(0,offset),...bag.keys()])].slice(0,24);
 return {ids,due:due.length};
}
function data(cards,ev,due=[],queue={},low=[]){
 const events={},weak=new Set(low);
 for(const x of ev||[]){if(!x?.w)continue;if((x.t||0)>=(events[x.w]?.t||0))events[x.w]=x;if(x.g===1||x.g===2)weak.add(x.w)}
 return {cards,events,due:due.map(String),queue,low:weak};
}
function prompt(id){
 const w=bag.get(id),v=window.VocabVerifyEngine;
 const seed=v.getSingleSensePrompt(w,null,'exposure');
 const q=Object.values(info.queue||{}).find(o=>String(o?.wordId)===id&&o.senseId===seed.senseId&&['due','pending'].includes(o.status)&&o.dueDateYmd<=s.day&&stages.includes(o.stage));
 const start=info.cards[id]?.history?.firstSeen||info.cards[id]?.fsrs?.lastReview||0;
 const elapsed=start?Math.floor(Date.parse(s.day)/86400000)-Math.floor(Date.parse(ymd(start))/86400000):0;
 let st=q?stages.indexOf(q.stage):elapsed>=7?2:elapsed>=1?1:0;
 if(s.rot[id]!=null)st=s.rot[id];else s.rot[id]=st;
 let pack=st?v.getSingleSensePrompt(w,seed.senseId,stages[st]):seed;
 if(pack.senseId!==seed.senseId||pack.postReveal.meaningZh!==seed.postReveal.meaningZh){pack=seed;st=0}
 s.senses||={};s.senses[id]=pack.senseId;const en=pack.preReveal.sentenceEn,zh=pack.postReveal.sentenceZh,word=w.word;
 const a=notes[en];return {id,word,st,en,zh,meaning:pack.postReveal.meaningZh,cloze:pack.preReveal.clozePrompt,a:a?.[0]===word.toLowerCase()?a:null};
}
function highlight(t,part){let i=part?t.indexOf(part):-1;return i<0?esc(t):esc(t.slice(0,i))+'<mark>'+esc(part)+'</mark>'+esc(t.slice(i+part.length))}
function paint(){
 if(!dlg?.open)return;
 const begin='<div class="mbar"><b>英语晨读</b>'+button('close','关闭')+'</div>';
 const storage='<p class="micro">离线可用 · 进度随原学习草稿保存。两端均更新并完成原同步后再接续，请勿同时操作。'+esc(warn)+'</p>';
 if(!s){
 const r=choose(info),min=recommended;
 dlg.innerHTML=begin+'<h2>从回忆开始</h2><p>'+(r.due?'本轮可选到期词 '+r.due+' 张，优先复习。':'当前配额内没有到期词。可用旧词或原句练习，不改复习间隔。')+'</p><div class="mr-plans">'+[15,30].map(n=>button('go'+n,(n===min?'今日 · ':'')+(n===15?'期末简版　15 分':'常规版　30 分'),n===min?'prime':'')).join('')+'</div><p>旧词 → 搭配 → 短句 → 遮住复述</p><p>15 分按 6 / 4 / 3 / 2 分配，30 分按 10 / 10 / 7 / 3 分配。到点停，积压不加倍。</p>'+storage;return;
 }
 const menu=labels.map((name,i)=>'<div class="'+(i===s.p?'on':'')+'">'+name+'<br>'+profiles[s.minutes][i]+' 分</div>').join('');
 const top=begin+'<div class="phases">'+menu+'</div><div class="mbar"><b id="mr-clock"></b>'+(!s.done?button('pause',running?'暂停':'继续晨读'):'')+'</div>';
 const undo=last?button('undo','撤销刚才的评分'):'';
 if(s.done||!running){
 dlg.innerHTML=top+'<h2>'+(s.done?(s.done==='timeout'?'时间到，今天停在这里':'这次已结束'):'停在'+labels[s.p])+'</h2><p>已用 '+Math.floor(s.spent.reduce((a,b)=>a+b,0)/60000)+' 分钟。实际自评 '+s.stats.reduce((a,b)=>a+b,0)+' 次。未完成部分不扣分。</p><p>未想起 '+s.stats[0]+'　费力 '+s.stats[1]+'　想起 '+s.stats[2]+'　轻松 '+s.stats[3]+'</p>'+undo+(s.done==='early'?button('resume','用剩余时间继续','prime'):'')+(!s.done?button('end','提前结束'):'')+storage;clock();return;
 }
 const p=prompt(s.ids[s.i]),due=s.p===0&&info.due.includes(p.id)&&!s.rated.includes(p.id);
 const target=esc(p.word),answer=esc(p.meaning),chunk=p.a;
 const todo=['先说出重点义。只觉得眼熟就选「仅认得」。','遮住词块，补全原句后朗读，再替换一个成分。','先独立翻译，指出主语和完整谓语。','合上提示，说出本句意思并口头复述。'][s.p];
 const masked=chunk&&chunk[1].length<p.en.length*0.8?p.en.replace(chunk[1],'______'):p.cloze;
 let question=s.p===0?'<h2 lang="en">'+target+'</h2><p class="sentence">'+esc(p.en)+'</p>':s.p===1?'<p class="sentence">'+esc(masked)+'</p><p>'+esc(chunk?chunk[2]:p.zh)+'</p>':s.p===2?'<p class="sentence">'+esc(p.en)+'</p>':'<p>'+esc(p.zh)+'</p>';
 let explanation='<h2>'+target+'　'+answer+'</h2><p class="sentence">'+highlight(p.en,chunk?.[1])+'</p><p>'+esc(p.zh)+'</p>';
 if(s.p===1||s.p===2)explanation+=chunk?'<div class="box"><b>'+esc(chunk[1])+' · '+esc(chunk[2])+'</b><p>'+esc(chunk[3])+'</p></div>':'<div class="box">这句只作原句回忆。核对重点义，再朗读一遍。</div>';
 let options=button('next',s.p===3?'复述后下一句':'下一张','prime');
 if(due&&spoken&&(guess==='miss'||guess==='familiar'))options='<p>看后才认识，不算主动想起。可按未想起自评或跳过。</p>'+button('rate1','未想起 · 记入复习')+button('next','不评分');else if(due&&spoken)options='<p>以下是自评，影响本词复习间隔。</p><div class="grades">'+['未想起','费力','想起','轻松'].map((x,i)=>button('rate'+(i+1),x)).join('')+'</div>'+button('next','跳过，不评分');
 const pre=(s.p===0?button('recall','已独立回忆，核对','prime')+button('familiar','仅认得，先核对'):button('reveal','已尝试，查看原句','prime'));
 const body='<div><small>'+sn[p.st]+'语境　·　'+esc(classify(p.id,info))+'　·　'+(due?'到期自评':'辅助练习，不改间隔')+'</small><p>'+todo+'</p>'+(visible?explanation:question)+'<div class="actions">'+(visible?options+button('hide','遮住再想')+button('speak','朗读原句'):pre)+(!visible&&s.p===0?button('miss','没想起，核对'):'')+'</div></div>';
 dlg.innerHTML=top+'<div class="mr-content">'+body+(s.p===2?lesson():'')+'</div><div class="last">'+undo+button('advance',s.p===3?'本次结束':'进入'+labels[s.p+1])+button('end','提前结束')+'</div>'+storage;
 clock();
}

function lesson(){
 const focus=[
 ['完整谓语','The data collected by the team were used to predict air quality.','团队收集的数据被用于预测空气质量。','The data 是主语，collected by the team 是过去分词短语，后置修饰 data。完整谓语是 were used，to predict air quality 说明用途。'],
 ['代词指向','The students checked the figures because they suspected an error.','学生们核对了数字，因为他们怀疑有误。','主句 The students checked the figures。because 引出原因，they 指学生们，suspected 是从句谓语。'],
 ['suggest 两种用法','I suggest taking an earlier train. / The tracks suggest that a deer passed here.','我建议坐早一点的火车。／这些足迹表明曾有鹿经过。','第一句 suggest doing 表建议。第二句主语为 The tracks，suggest 表明，that 从句给出推断。两句不共用判分。'],
 ['熟词僻义','We filled our bottles at a mountain spring. / The trees bloom in spring.','我们在山泉边灌满了水瓶。／树木在春天开花。','第一句谓语 filled，at a mountain spring 表地点。第二句谓语 bloom，in spring 表时间。只对照用法，不打分。']
 ][Math.floor((Date.parse(s.day)-259200000)/86400000+40000)%4]||null;
 if(!focus)return '';
 return '<aside class="box"><small>每天一个语法点</small><h3>'+focus[0]+'</h3><p>'+focus[1]+'</p>'+(s.explained?'<p>'+focus[2]+'</p><p>'+focus[3]+'</p>'+button('grammar','遮住讲解'):button('grammar','先译完，再看讲解'))+'</aside>';
}
function left(){return profiles[s.minutes][s.p]*60000-s.spent[s.p]}
function clock(){
 const e=dlg.querySelector('#mr-clock');if(!e)return;
 const n=Math.max(0,Math.ceil(left()/1000));e.textContent=s.done?'已停表':labels[s.p]+'　'+Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
}
function reset(){visible=false;spoken=false;guess='';s.explained=false;s.shown=false}
function nextPhase(){
 if(s.p===3){running=false;s.done='timeout';reset()}else{s.p++;s.i=0;reset()}
}
function tick(){
 if(!dlg?.open)return false;
 if(s&&s.day!==ymd()){running=false;s=null;last=null;warn='已跨日，重新选择今天的时长。';info=env.snapshot();paint();return true}
 if(!s||!running)return false;
 const now=Date.now();let delta=Math.max(0,now-stamp);stamp=now;const before=s.p;
 while(delta>0&&!s.done){const t=Math.min(delta,Math.max(0,left()));s.spent[s.p]+=t;delta-=t;if(left()<=0)nextPhase()}
 if(s.done||s.p!==before){paint();store();return true}
 clock();return false;
}
function pause(){tick();running=false;store()}
function close(){pause();clearInterval(clockId);dlg.close();if('speechSynthesis'in window)speechSynthesis.cancel();env.refresh?.()}
function open(){
 if(!env||dlg?.open)return;
 prepare();info=env.snapshot();s=pull();env.rev=env.hub().drafts?.[dayKey()]?.updatedAt||0;
 running=false;warn='';last=null;visible=!!s?.shown;spoken=false;
 if(!dlg){
  dlg=document.createElement('dialog');dlg.className='mr443';document.body.append(dlg);
  dlg.addEventListener('cancel',e=>{e.preventDefault();close()});
  dlg.addEventListener('keydown',e=>e.stopPropagation());
  dlg.addEventListener('click',click);
 }
 dlg.showModal();paint();clockId=setInterval(()=>{if(tick()||!running)return;if(Date.now()-phase>15000){phase=Date.now();store()}},500)
}
function click(e){
 e.stopPropagation();
 const k=e.target.closest('[data-mr]')?.dataset.mr;
 if(!k)return;
 if(k==='close'){close();return}
 if(tick())return;
 if(!s){
  if(!['go15','go30'].includes(k))return;
  const pick=choose(info);
  s={day:ymd(),minutes:Number(k.slice(2)),ids:pick.ids,p:0,i:0,spent:[0,0,0,0],stats:[0,0,0,0],rated:[],rot:{},shown:false};
  running=true;stamp=Date.now();reset();
 }else if(k==='pause'||k==='resume'){
  if(s.done==='timeout')return;
  s.done='';running=!running;stamp=Date.now();
 }else if(k==='end'){running=false;s.done='early'}
 else if(k==='undo'&&last){
  if(env.undo(last.ev)){s.stats[last.g-1]--;s.rated=s.rated.filter(x=>x!==last.id);if(s.p===0){s.i=last.i;visible=true;spoken=true}info=env.snapshot();warn='已撤销刚才的自评。'}else warn='记录发生变化，无法安全撤销。';
  last=null;
 }else if(running){
  const id=s.ids[s.i];
  if(k==='speak'){
   const msg=prompt(id).en;
   try{const u=new SpeechSynthesisUtterance(msg);u.lang='en-US';u.onerror=()=>{warn='此设备没有可用语音，请自行朗读。';paint()};speechSynthesis.cancel();speechSynthesis.speak(u)}catch{warn='当前没有可用语音，请自行朗读。';paint()}return
  }
  if(k==='advance'){if(s.p===3){running=false;s.done='early'}else nextPhase()}
  else if(k==='grammar')s.explained=!s.explained;
  else if(k==='hide'){visible=false;spoken=false}
  else if(['recall','familiar','miss','reveal'].includes(k)){visible=true;spoken=(k==='recall'||k==='miss'||k==='familiar')&&!s.peek?.includes(id);guess=k;if(s.p===0){s.peek||=[];if(!s.peek.includes(id))s.peek.push(id)}}
  else if(k==='next'||k.startsWith('rate')){
   if(!visible)return;
   if(k.startsWith('rate')){
    const g=Number(k.slice(-1));
    if(!spoken||s.p||!info.due.includes(id)||s.rated.includes(id)||g<1||g>4||((guess==='miss'||guess==='familiar')&&g!==1))return;
    const ev=env.rate(id,g);
    if(!ev){warn='这张卡的到期状态已变或未保存。请跳过，不会重复评分。';spoken=false;paint();return}
    last={id,g,ev,i:s.i};s.rated.push(id);s.stats[g-1]++;info=env.snapshot();
   }
   s.i++;if(s.i>=s.ids.length){s.i=0;if(s.p<3)nextPhase();else{running=false;s.done='early'}}
   reset()
  }
 }
 if(s)s.shown=visible;paint();if(s)store();
}
document.addEventListener('click',e=>{if(e.target.closest?.('[data-mr="open"]')){e.preventDefault();e.stopImmediatePropagation();open()}},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dlg?.open){pause();paint()}});
window.addEventListener('pagehide',()=>{if(dlg?.open)pause()});
return {seen,bind(x){env=x},banner,prefer,data,open};
})();
