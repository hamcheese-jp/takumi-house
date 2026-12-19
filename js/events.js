// Per-substep construction guides (棟梁・源さんの現場ノート), realistic interaction types,
// 8 interactive site events (地鎮祭, 夕立養生, 配筋検査, 差し入れ, 上棟餅まき, 迷い猫, 施主相談, テープカット),
// and Master Craftsman rank titles.
(function () {
  // Interaction modes:
  //   "hit"    -> tap repeatedly (2-3 hits) to drive stakes / nails / rebar / bolts down progressively
  //   "hold"   -> hold gently to lower heavy beams / panels / windows / furniture with crane/care
  //   "dig"    -> 2-pass careful excavation (表土はぎ -> 床付け GL-580mm)
  //   "timing" -> tap glowing part, then hit the green Master zone on the precision gauge!
  //   "sweep"  -> slow, tactile drag-paint or tap (rate-limited so it feels like real pouring/laying)
  const SUBSTEP_GUIDES = {
    // Stage 1: 遣り方・縄張り
    "0_0": {
      mode: "hit", hits: 3, badge: "🔨 3回タップで打込み",
      action: "青く光る木杭を1本ずつトントン3回タップして地面へ打ち込もう",
      why: "遣り方（やりかた）は家の正確な位置と高さを決める最初の基準。ここがズレると家全体が傾いてしまいます。",
    },
    "0_1": {
      mode: "timing", hits: 1, badge: "🎯 水平・矩出し確認",
      action: "貫板や水糸をタップし、水平・直角（3:4:5の矩出し）を緑ゾーンで決めよう",
      why: "水糸（みずいと）は建物の芯を示す命の線。ピシッと基礎天端GL+380mmの基準高と直角を出します。",
    },
    // Stage 2: 根切り・掘削
    "1_0": {
      mode: "dig", hits: 2, badge: "⛏ 2回掘ってGL-580mm",
      action: "土の区画を1回で『表土はぎ』、2回目で『床付け（GL-580mm）』まで丁寧に掘り下げよう",
      why: "ベタ基礎の下に砕石とコンクリートを厚く入れるため、軟らかい表土をすべて取り除き固い支持層まで掘ります。",
    },
    // Stage 3: 砕石・転圧・防湿シート・捨てコン
    "2_0": {
      mode: "sweep", hits: 1, badge: "🪨 丁寧になぞり敷き",
      action: "掘削した底の青い区画を順番にタップ／ゆっくりなぞって砕石を敷き詰めよう",
      why: "クラッシャラン（砕石）は地盤を安定させ、基礎下からの水はけも良くするクッション層です。",
    },
    "2_1": {
      mode: "compact", batch: 3, hits: 1, badge: "💥 振動ランマー転圧",
      action: "砕石をタップし、プレートランマーを長押しして一気に締め固めよう（1回で3区画）",
      why: "敷いただけの砕石はフワフワ。しっかり転圧しないと重さで家が不等沈下してしまいます。",
    },
    "2_2": {
      mode: "hold", hits: 1, badge: "✋ 長押しでシート展開",
      action: "各エリアを少し長押ししてシワのないよう防湿シートをピタッと敷こう",
      why: "地面からの湿気が床下へ上がってくるのを防ぎ、大切なヒノキ土台を腐朽やシロアリから守ります。",
    },
    "2_3": {
      mode: "timing", hits: 1, badge: "🎯 捨てコン＆墨出し",
      action: "外周の捨てコンをタップし、墨出し（型枠・基礎芯の基準線）を緑ゾーンで決めよう",
      why: "捨てコンは強度ではなく正確な墨出し用。ここへ引いた墨線通りに外周型枠を真っ直ぐ立てます。",
    },
    // Stage 4: 外周型枠・スペーサー
    "3_0": {
      mode: "hit", hits: 2, badge: "🔨 2回固定でガッチリ",
      action: "黄褐色の型枠パネルを2回タップしてサポート材ごとしっかり固定しよう",
      why: "生コンクリートは液体なので、1m³あたり2.4トンもの強い側圧がかかります。確実な固定が不可欠です。",
    },
    "3_1": {
      mode: "sweep", hits: 1, badge: "🧱 サイコロ均等配置",
      action: "灰色のスペーサーを底面に配置（底面60mm・側面40mmのかぶり厚確保）",
      why: "鉄筋が地面や空気に触れると錆びて弱くなります。建築基準法の最小かぶり厚（底60mm・側40mm）を守ります。",
    },
    // Stage 5: 鉄筋組み・配筋
    "4_0": {
      mode: "hold", hits: 1, badge: "✋ 長押しで主筋据付",
      action: "太いD13主筋を長押しで外周に慎重に降ろして据え付けよう",
      why: "ベタ基礎の外周は地中梁（ちちゅうばり）。地震の引き抜き力を受け止める背骨のような鉄筋です。",
    },
    "4_1": {
      mode: "sweep", hits: 1, badge: "▦ 順番に格子組み",
      action: "スラブのD10鉄筋を縦横に1本ずつ丁寧に並べて格子網を作ろう",
      why: "建物全体の重さを面で支える『ベタ基礎』。鉄筋が等間隔に並んでいるかを配筋検査で厳しく見ます。",
    },
    "4_2": {
      mode: "hit", hits: 2, badge: "🔨 2回タップで垂直出し",
      action: "立ち上がり縦筋を2回タップして真っ直ぐ垂直に立てよう",
      why: "あとから流し込む基礎立ち上がり壁の芯になる鉄筋です。曲がっていると壁の強度が落ちます。",
    },
    "4_3": {
      mode: "screw", screwKind: "hacker", batch: 3, hits: 1, badge: "🌀 ハッカー結束締め",
      action: "交差点をタップし、ハッカーを右回し（時計回り）して結束線を縛ろう（1回で3か所）",
      why: "生コン打設時の振動で鉄筋がズレないように、ハッカーを使って鉄筋交差部を結束線でガッチリ縛ります。",
    },
    // Stage 6: 先行配管・生コン打設
    "5_0": {
      mode: "level", slope: true, batch: 3, hits: 1, badge: "📐 気泡管で勾配1/50",
      action: "配管をタップし、気泡管で1/50（20mm/m）の自然な排水勾配を出そう（1回で3本）",
      why: "床下先行配管（さや管ヘッダー工法）で勾配1/50を確保すると、詰まりにくく将来の点検・交換も容易です。",
    },
    "5_1": {
      mode: "trowel", trowelKind: "slab", batch: 3, hits: 1, badge: "🫗 バイブ＆トンボ均し",
      action: "区画をタップし、気泡を潰しながら（ジャンカ防止）生コン面を平らに均そう（1回で3区画）",
      why: "バイブレーターで空気を抜き丁寧に均すことで、空洞（ジャンカ）のない強固なスラブ厚200mmの基礎になります。",
    },
    "5_2": {
      mode: "timing", hits: 1, badge: "🎯 先付けアンカー芯出し",
      action: "治具付きアンカーボルトをタップし、緑ゾーンで正確に土台芯へセットしよう",
      why: "打設前に治具で位置決めする『先付け工法』。土台と基礎を直結する命のボルトなので数ミリも狂わせません。",
    },
    "5_3": {
      mode: "trowel", trowelKind: "stem", batch: 3, hits: 1, badge: "🫗 天端レベラー均し",
      action: "立ち上がり型枠をタップし、天端レベラーを鏡面に均して7日養生しよう（1回で3面）",
      why: "コンクリートは水和反応で固まります。セルフレベラーで水平±1mm以内に仕上げ、じっくり養生します。",
    },
    // Stage 7: 脱型・土台・床下断熱
    "6_0": {
      mode: "sweep", hits: 1, badge: "⬛ 基礎パッキン全周敷き",
      action: "基礎天端に黒いパッキンを敷こう（居室は換気型、玄関・浴室は気密型）",
      why: "床下に湿気がこもらないよう全周換気しつつ、玄関土間や浴室は気密パッキンで冷気・虫を遮断します。",
    },
    "6_1": {
      mode: "hold", hits: 1, badge: "✋ ヒノキ土台を据付",
      action: "香り高いヒノキの土台・大引・鋼製束を長押しで丁寧に降ろそう",
      why: "防蟻・耐久性に優れた国産ヒノキを使用。鋼製束（こうせいづか）で床下のたわみをゼロにします。",
    },
    "6_2": {
      mode: "screw", screwKind: "wrench", batch: 3, hits: 1, badge: "🔩 レンチ右回しトルク締め",
      action: "ナットをタップし、レンチを時計回りに回して適正トルクまで締め付けよう（1回で3本）",
      why: "座金とナットを右回しで適正トルク緊結。木材の乾燥痩せも見越した施工で地震の引き抜きを防ぎます。",
    },
    "6_3": {
      mode: "cut", foam: true, batch: 4, hits: 1, badge: "🔪 断熱カッター墨線切り",
      action: "断熱パネルをタップし、墨線に沿ってカッターでぴったり切断しよう（1回で4枚）",
      why: "足元の底冷えを防ぐ大切な断熱層。たった数ミリの隙間でも断熱性能が大きく落ちてしまいます。",
    },
    "6_4": {
      mode: "hit", hits: 2, badge: "🔨 N75釘 150mmピッチ",
      action: "構造用合板（24mm）を各2回タップして外周150mmピッチで釘打ちしよう",
      why: "分厚い合板を土台に直貼りする『剛床工法』。規定ピッチのN75釘留めで地震の水平ねじれに強くなります。",
    },
    // Stage 8: 軸組・建方（上棟）
    "7_0": {
      mode: "level", batch: 4, hits: 1, badge: "📐 下げ振りで垂直出し",
      action: "1F柱をタップし、気泡管を0.0°の中央へ合わせて真っ直ぐ建てよう（1回で4本）",
      why: "『建方（たてかた）』は家づくり一番の花形！大工さんたちが息を合わせて一気に骨組みを組みます。",
    },
    "7_1": {
      mode: "hit", hits: 2, badge: "🔨 金物でガッチリ締結",
      action: "斜めの筋交い（すじかい）を2回タップして耐震金物で止めよう",
      why: "四角形は横揺れに弱いですが、斜めの筋交いで三角形を作ることで耐震等級3の強さが生まれます。",
    },
    "7_2": {
      mode: "crane", batch: 5, hits: 1, badge: "🏗 ラフタークレーン操縦",
      action: "2F床梁・剛床をタップし、クレーンを旋回＆荷下ろしして緑枠へ着地させよう！（1回で5部材）",
      why: "重い米松の梁はラフタークレーン（レッカー車）で吊り上げ、大工さんの合図でミリ単位に据え付けます。",
    },
    "7_3": {
      mode: "level", batch: 4, hits: 1, badge: "📐 2F柱の垂直ロック",
      action: "2Fの柱と軒桁をタップし、気泡管を中央に合わせて垂直を確認しよう（1回で4本）",
      why: "高い場所の作業ほど慎重に。軒桁（のきげた）が屋根の重さ全体を受け止める外周の輪になります。",
    },
    "7_4": {
      mode: "crane", isRidge: true, batch: 3, hits: 1, badge: "🏗 クレーンで祝・棟木納め！",
      action: "小屋束・最頂部の棟木をクレーンで慎重に吊り上げ、上棟を決めよう！（1回で3部材）",
      why: "棟木が納まる瞬間が『上棟』。昔からご近所さんへの感謝を込めて餅まきでお祝いしてきました。",
    },
    // Stage 9: 屋根骨組み・下地
    "8_0": {
      mode: "hit", hits: 2, badge: "🔨 2回打ちで垂木固定",
      action: "屋根斜面の垂木（たるき）を1本ずつ2回タップで打ち付けよう",
      why: "4.2寸勾配の美しい屋根ラインを支える細い角材。等間隔の並びが外観の美しさにも直結します。",
    },
    "8_1": {
      mode: "cut", foam: false, batch: 2, hits: 1, badge: "🪚 ノコギリで野地板カット",
      action: "野地板をタップし、墨線に沿ってノコギリで切って軒先を揃えよう（1回で2枚）",
      why: "屋根材の下地になる強固な板。台風時の吹き上げにも負けないよう釘ピッチを守ります。",
    },
    "8_2": {
      mode: "hold", hits: 1, badge: "✋ 防水シートをピンッと",
      action: "黒い改質アスファルトルーフィングを長押しで軒先から重ね張りしよう",
      why: "実は雨漏りを最終的に防いでいるのは瓦ではなくこの防水シート！下から上へ重ねて張るのが鉄則です。",
    },
    // Stage 10: 構造壁・サッシ・防水
    "9_0": {
      mode: "hit", hits: 2, badge: "🔨 2回打ちで耐力壁",
      action: "窓開口を残した構造用合板を2回タップしてしっかり釘打ちしよう",
      why: "面全体で地震の力を受け止める『耐力壁』。筋交い＋合板のハイブリッドで鉄壁の耐震性を実現します。",
    },
    "9_1": {
      mode: "hold", hits: 1, badge: "✋ サッシを慎重に嵌め込み",
      action: "窓サッシや玄関ドアを長押しで開口部へ水平に据え付けよう",
      why: "家の熱の半分以上は窓から出入りします！高断熱樹脂サッシを選ぶと冷暖房費がぐっと減ります。",
    },
    "9_2": {
      mode: "sweep", hits: 1, badge: "🛡 下→上の逆瓦張り防水",
      action: "サッシ周りを防水テープ止めし、白い透湿防水シートを下→上の順で重ね張りしよう",
      why: "雨仕舞の鉄則は下→上（重ね幅90mm以上）！壁内の湿気は逃がし、外からの雨水だけを確実に止めます。",
    },
    // Stage 11: 屋根材・外壁仕上げ
    "10_0": {
      mode: "hit", hits: 2, badge: "🔨 軒先から棟へ葺き上げ",
      action: "屋根材は下（軒先）から上（棟）へ順番に2回タップで固定しよう",
      why: "水の流れに沿って下から重ねるのが原則。ガルバリウム鋼板は軽量で耐震性◎、太陽光付はZEH仕様です。",
    },
    "10_1": {
      mode: "hold", hits: 1, badge: "✋ 通気工法で外壁施工",
      action: "防水シートの外に通気層（胴縁）を挟んで外壁仕上げ材を長押し施工しよう",
      why: "外壁裏に空気の通り道を作る『外壁通気工法』で壁内結露を防ぎ、木材と外壁の寿命を大幅に伸ばします。",
    },
    "10_2": {
      mode: "hold", hits: 1, badge: "✋ 庇・バルコニー設置",
      action: "玄関庇（ひさし）と2Fバルコニー手すりを長押しで取り付けよう",
      why: "深い庇は雨の日のお出かけを快適にし、夏の強い日差しを遮るパッシブデザインの知恵です。",
    },
    // Stage 12: 電気配線・断熱・石膏ボード
    "11_0": {
      mode: "wire", batch: 2, hits: 1, badge: "⚡ 黒/白/緑 3色結線",
      action: "配線をタップし、黒（L）・白（N）・緑（アース）を正しい端子へ結線しよう（1回で2回路）",
      why: "壁を閉じる前に行う大事な電気工事。コンセントや照明の位置を思い描きながら施工します。",
    },
    "11_1": {
      mode: "cut", foam: true, batch: 2, hits: 1, badge: "🔪 断熱材サイズカット",
      action: "壁断熱をタップし、柱間に合わせてカッターで切り揃えて充填しよう（1回で2面）",
      why: "右上からグラスウール／吹付ウレタン／ネオマフォーム（等級7）を選べ、UA値がリアルタイムで変化します！",
    },
    "11_2": {
      mode: "screw", screwKind: "driver", batch: 2, hits: 1, badge: "🌀 インパクトでビス留め",
      action: "石膏ボードをタップし、ドライバを時計回りに回してビスを面一に留めよう（1回で2枚）",
      why: "石膏は結晶水を含むため優れた防火・遮音性を発揮。めり込ませず紙面と平ら（面一）に留めるのがコツです。",
    },
    // Stage 13: 内装床・階段・家具
    "12_0": {
      mode: "sweep", hits: 1, badge: "🪵 床材・琉球畳を施工",
      action: "無垢フローリングや琉球畳をタップして部屋全体を美しく仕上げよう",
      why: "オーク・ヒノキ・ヘリンボーンなど床の表情ひとつで部屋全体の空気が劇的に変わります。",
    },
    "12_1": {
      mode: "hit", hits: 2, badge: "🔨 1段ずつ丁寧に施工",
      action: "ヒノキの階段踏板を1段ずつ2回タップでささら桁へ固定しよう",
      why: "蹴上219mm・踏面250mmで建築基準法（蹴上230mm以下・踏面150mm以上）に余裕で適合しています。",
    },
    "12_2": {
      mode: "hold", hits: 1, badge: "✋ 1F 設備・家具搬入",
      action: "キッチン・浴槽・洗濯機・L字ソファ・ダイニングを長押しで丁寧に搬入しよう",
      why: "水回りと生活動線を意識した15帖LDK。床や壁を傷つけないよう、養生しながら慎重に設置します。",
    },
    "12_3": {
      mode: "hold", hits: 1, badge: "✋ 2F 家具・照明設置",
      action: "主寝室ベッド・書斎PC・本棚・照明を長押しで設置しよう",
      why: "設置した照明は時間帯スライダーを夕方・夜に動かすと、実際に室内と窓を温かく照らします！",
    },
    // Stage 14: 外構・植栽・完成照明
    "13_0": {
      mode: "hold", hits: 1, badge: "✋ ポーチ・デッキ施工",
      action: "玄関タイルポーチと南側ウッドデッキ・テラスチェアを丁寧に設置しよう",
      why: "リビングとフラットにつながるウッドデッキは『第二のリビング』。季節の風を感じられます。",
    },
    "13_1": {
      mode: "hit", hits: 2, badge: "🔨 門柱・柵・設備設置",
      action: "フェンス・門柱・エコキュート・室外機・竪樋を2回タップで固定しよう",
      why: "エコキュートや雨水桝、EVコンセントなど、暮らしを裏で支える大切な設備を仕上げます。",
    },
    "13_2": {
      mode: "hold", hits: 1, badge: "🌳 植栽・庭園灯で完成！",
      action: "シンボルツリー・低木・ソーラー灯を植えて、いよいよお引き渡しへ！",
      why: "紅葉モミジや桜など樹種を変えると、庭に舞う花びらや落ち葉の演出も季節感たっぷりに変化します。",
    },
  };

  // 8 Heartfelt, Interactive Japanese Homebuilding Site Events!
  const SITE_EVENTS = [
    {
      id: "jichinsai",
      triggerStage: 0,
      triggerSub: 0,
      when: "before",
      icon: "⛩",
      kicker: "伝統儀式イベント",
      title: "地鎮祭（じちんさい）",
      body: "いよいよマイホームの着工日！土地の神様に工事の安全と家族の繁栄をお祈りしましょう。どちらの形式にしますか？",
      choices: [
        { label: "神主さんを呼んで正式に祈願（+丁寧度3・ご近所+15）", effect: { quality: 3, neighbor: 15, satisfaction: 10, cost: 35000, badge: "地鎮祭（正式）" }, reply: "清々しい祝詞が響き渡りました！『よし、最高の家を建てるぞ！』と源さんも気合十分です。" },
        { label: "家族で略式（盛り塩・お神酒）（+丁寧度2・節約）", effect: { quality: 2, neighbor: 10, satisfaction: 12, cost: 5000, badge: "地鎮祭（家族）" }, reply: "家族みんなの笑顔であたたかな着工式になりました！安全第一で進めましょう。" },
      ],
    },
    {
      id: "rain_shower",
      triggerStage: 3,
      triggerSub: 1,
      when: "after",
      icon: "☔",
      kicker: "ハプニング！天気急変",
      title: "突然の夕立・にわか雨！",
      body: "あっ！空が急に暗くなって大粒の雨が降ってきた！型枠と鉄筋にブルーシートをかぶせて養生しよう！",
      isRain: true,
      choices: [
        { label: "急いでブルーシートで完全養生する！", effect: { quality: 4, masterPts: 15, badge: "雨養生達人" }, reply: "ナイス判断！素早いシート養生で鉄筋も型枠もバッチリ守れました。棟梁『さすがだ！』" },
        { label: "雨が上がるまで小休憩して水抜き確認", effect: { quality: 1, neighbor: 5, satisfaction: 5, badge: "雨上がり確認" }, reply: "少し濡れましたが、丁寧に水抜きと点検をして問題なし！焦らず安全作業が一番です。" },
      ],
    },
    {
      id: "rebar_inspect",
      triggerStage: 4,
      triggerSub: 3,
      when: "after",
      icon: "📋",
      kicker: "第三者機関・現場検査",
      title: "配筋検査（スタンプを押そう！）",
      body: "コンクリートを流す前の大切な検査日！検査員と一緒に3項目をチェックして『合格』のはんこを押しましょう。",
      isStampCheck: true,
      checks: [
        { label: "かぶり厚さ 底面60mm / 側面40mm", note: "OK！建築基準法・防錆基準クリア" },
        { label: "外周主筋 D13 / ベース D10 間隔", note: "OK！構造図どおりに整然と配筋" },
        { label: "結束線の緊結・定着長さ（40d以上）", note: "OK！打設振動でもズレない強度" },
      ],
      reward: { quality: 4, masterPts: 25, satisfaction: 15, badge: "配筋検査一発合格" },
      reply: "全3項目に『合格』印が押されました！これで安心して生コンを打設できます。",
    },
    {
      id: "sashiire",
      triggerStage: 6,
      triggerSub: 4,
      when: "after",
      icon: "🍵",
      kicker: "ほっこり現場イベント",
      title: "お施主さん＆ご近所の差し入れ！",
      body: "「いつも丁寧な作業ありがとう」とお施主さんと隣家の方が冷たいお茶とたい焼きを届けてくれました！",
      choices: [
        { label: "みんなで一息ついて感謝を伝える（+満足度・好感度）", effect: { quality: 3, neighbor: 20, satisfaction: 18, badge: "ご近所円満" }, reply: "和気あいあいとした休憩時間になりました。隣家の方ともすっかり仲良しに！" },
        { label: "お礼を伝えて集中施工を続ける（+匠ポイント）", effect: { quality: 2, masterPts: 20, neighbor: 10, badge: "職人魂" }, reply: "『ありがとうございます、仕上げまで頑張ります！』と誠実な仕事ぶりが評判に。" },
      ],
    },
    {
      id: "joutou_mochi",
      triggerStage: 7,
      triggerSub: 4,
      when: "after",
      icon: "🎉",
      kicker: "最大のお祝いイベント",
      title: "祝・上棟式＆餅まき！",
      body: "最頂部の棟木がピタリと納まり、家の骨格が完成しました！地域の皆さんへ紅白もちをまいて一緒にお祝いしよう！",
      isConfetti: true,
      choices: [
        { label: "紅白もちを盛大にまく！（+ご近所大満足！）", effect: { quality: 3, neighbor: 30, satisfaction: 25, masterPts: 30, badge: "祝・上棟餅まき" }, reply: "わあーっ！『おめでとうございます！』と歓声が上がり、紅白もちと金吹雪が空いっぱいに舞いました！" },
        { label: "五円玉を添えて一本締めで厳かに", effect: { quality: 4, neighbor: 20, satisfaction: 22, masterPts: 25, badge: "厳粛なる上棟" }, reply: "よーっ、シャン！気持ちのいい一本締めが現場に響き渡りました。" },
      ],
    },
    {
      id: "owner_request",
      triggerStage: 10,
      triggerSub: 0,
      when: "before",
      icon: "💡",
      kicker: "お施主さんからの相談",
      title: "外観デザインのこだわりリクエスト！",
      body: "『せっかくの注文住宅だから、外観テーマを決めたいんです！』好きなスタイルを選ぶと、実際の建材に即時反映されます！",
      choices: [
        { label: "☀ ZEH省エネ仕様（太陽光付×白漆喰×樹脂白サッシ）", styleSet: { roof: "roof_solar", siding: "siding_shikkui", sash: "sash_white" }, effect: { satisfaction: 25, masterPts: 20, badge: "ZEHエコ住宅" }, reply: "光熱費をぐっと抑える最先端ZEH仕様に決定！南屋根に太陽光パネルが輝きます。" },
        { label: "🏯 和モダン（和瓦×焼杉黒×木目サッシ）", styleSet: { roof: "roof_kawara", siding: "siding_yakisugi", sash: "sash_wood" }, effect: { satisfaction: 25, masterPts: 20, badge: "和モダンの匠" }, reply: "重厚で上品な日本の和モダン外観に決まりました！経年変化も楽しみです。" },
        { label: "🌲 北欧ナチュラル（モス緑×木板張×ブラック）", styleSet: { roof: "roof_moss", siding: "siding_wood", sash: "sash_dark" }, effect: { satisfaction: 25, masterPts: 20, badge: "北欧スタイル" }, reply: "緑の庭に溶け込むあたたかい北欧ナチュラル外観に決まりました！" },
      ],
    },
    {
      id: "stray_cat",
      triggerStage: 12,
      triggerSub: 2,
      when: "after",
      icon: "🐱",
      kicker: "かわいい来訪者",
      title: "現場に三毛猫が遊びに来た！",
      body: "ニャ〜♪ 新しくできたリビングの日だまりに、人なつっこい三毛猫がトコトコ遊びに来ました！",
      spawnCat: true,
      choices: [
        { label: "そっとお水とおやつを置く（ウッドデッキに住み着くかも！）", effect: { satisfaction: 22, neighbor: 15, badge: "看板猫のいる家" }, reply: "ゴロゴロ喉を鳴らしてお昼寝を始めました。これからウッドデッキでいつでも会えますよ！" },
        { label: "邪魔しないよう静かに見守りながら作業", effect: { quality: 3, satisfaction: 15, badge: "動物好きの棟梁" }, reply: "陽だまりでのんびり毛づくろいしています。現場のみんなも思わず笑顔に！" },
      ],
    },
    {
      id: "ribbon_cut",
      triggerStage: 13,
      triggerSub: 2,
      when: "after",
      icon: "✂",
      kicker: "感動のフィナーレ",
      title: "竣工・お引き渡しテープカット！",
      body: "土台からひとつひとつ手で作り上げたマイホームがついに完成！最後に赤いリボンをカットしてお引き渡しを祝いましょう！",
      isConfetti: true,
      choices: [
        { label: "✂ せーの、テープカット！！", effect: { satisfaction: 30, neighbor: 20, masterPts: 40, badge: "伝説の家づくり" }, reply: "パチン！大きな拍手とともに鍵をお渡ししました。新しい家族の物語が始まります！" },
      ],
    },
  ];

  function getMasterRank(masterPts, quality) {
    const score = masterPts + Math.max(0, quality - 70) * 1.5;
    if (score >= 160) return "伝説の名工";
    if (score >= 100) return "一級棟梁";
    if (score >= 50) return "一人前の大工";
    return "見習い大工";
  }

  window.GUIDE_DATA = {
    SUBSTEP_GUIDES,
    SITE_EVENTS,
    getSubGuide: (sIdx, subIdx) => SUBSTEP_GUIDES[`${sIdx}_${subIdx}`] || {
      mode: "hit", hits: 2, badge: "🔨 2回タップで施工",
      action: "青く光る設計ガイドをタップして丁寧に施工しよう",
      why: "ひとつひとつの確実な施工が長く安心して住める家につながります。",
    },
    getMasterRank,
  };
})();
