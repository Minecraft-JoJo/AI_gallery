/**
 * 已知作品的标题 / 角色 / 标签 / 排序覆盖表。
 * 不在表里的新图片会自动使用文件名派生标题，并按提示词内容猜测角色 —— 无需改这里。
 */
export interface Override {
  title: string;
  char: string;
  tags: string[];
  order: number;
}

export const OVERRIDES: Record<string, Override> = {
  krea2_rain_neon_street: { title: "雨夜霓虹街头", char: "原创角色", tags: ["雨夜", "霓虹", "透明伞", "低角度"], order: 1 },
  krea2_greenhouse_library: { title: "阳光温室图书馆", char: "原创角色", tags: ["温室", "图书馆", "漂浮书", "奇幻"], order: 2 },
  krea2_seaside_station_summer: { title: "夏日海边小站", char: "原创角色", tags: ["海边", "夏日", "草帽", "晴空"], order: 3 },
  krea2_raiden_moonlit_torii: { title: "月夜鸟居", char: "雷电影", tags: ["月夜", "鸟居", "神社", "紫电"], order: 4 },
  krea2_raiden_storm_cliff: { title: "黄昏雷暴悬崖", char: "雷电影", tags: ["黄昏", "雷暴", "悬崖"], order: 5 },
  krea2_raiden_wisteria_veranda: { title: "紫藤庭院缘侧", char: "雷电影", tags: ["紫藤", "庭院", "晨光"], order: 6 },
  krea2_mona_starry_terrace: { title: "星空天文台", char: "莫娜", tags: ["星空", "天文台", "夜色"], order: 7 },
  krea2_mona_fountain_plaza: { title: "广场喷泉", char: "莫娜", tags: ["广场", "喷泉", "晴天"], order: 8 },
  krea2_mona_staircase_goldenhour: { title: "黄昏石阶", char: "莫娜", tags: ["黄昏", "石阶", "回眸"], order: 9 },
  krea2_10_nahida_rain_alley_yukata: { title: "雨天老街浴衣", char: "纳西妲", tags: ["雨天", "浴衣", "老街"], order: 10 },
  krea2_11_nahida_autumn_tree_reading: { title: "秋日树屋阅读", char: "纳西妲", tags: ["秋天", "读书", "高角度"], order: 11 },
  krea2_12_nahida_winter_snow_lantern: { title: "雪夜提灯", char: "纳西妲", tags: ["雪夜", "提灯", "冬"], order: 12 },
  krea2_13_nahida_festival_fireworks: { title: "夏日祭烟花", char: "纳西妲", tags: ["烟花", "夏日祭", "仙女棒", "夜景"], order: 13 },
  krea2_14_nahida_seaside_bicycle: { title: "海边单车", char: "纳西妲", tags: ["海边", "单车", "夏天"], order: 14 },
  krea2_15_nahida_bakery_counter: { title: "面包店柜台", char: "纳西妲", tags: ["面包店", "柜台", "暖光"], order: 15 },
  krea2_16_nahida_ruins_runes: { title: "遗迹符文", char: "纳西妲", tags: ["遗迹", "符文", "广角"], order: 16 },
  krea2_17_nahida_dream_meadow_topdown: { title: "梦境花田俯拍", char: "纳西妲", tags: ["梦境", "花田", "俯拍"], order: 17 },
  krea2_18_nahida_city_street_icecream: { title: "街头冰淇淋", char: "纳西妲", tags: ["街头", "冰淇淋", "抓拍"], order: 18 },
  krea2_19_nahida_tea_room_matcha: { title: "茶室点茶", char: "纳西妲", tags: ["茶室", "抹茶", "和风"], order: 19 },
  krea2_20_raiden_sumi_bamboo_moon: { title: "水墨竹林巨月", char: "雷电影", tags: ["水墨", "竹林", "巨月"], order: 20 },
  krea2_21_raiden_retro90s_rooftop: { title: "90年代赛璐珞屋顶", char: "雷电影", tags: ["复古", "赛璐珞", "屋顶", "黄昏"], order: 21 },
  krea2_22_raiden_stained_glass: { title: "彩绘玻璃窗", char: "雷电影", tags: ["彩绘玻璃", "教堂窗"], order: 22 },
  krea2_23_raiden_fisheye_storm: { title: "鱼眼雷暴海岸", char: "雷电影", tags: ["鱼眼", "雷暴", "海岸", "低角度"], order: 23 },
  krea2_24_klee_crayon_clover_hill: { title: "蜡笔绘本四叶草山", char: "可莉", tags: ["蜡笔", "绘本", "四叶草"], order: 24 },
  krea2_25_klee_papercraft_diorama: { title: "纸艺立体场景", char: "可莉", tags: ["纸艺", "立体", "手工"], order: 25 },
  krea2_26_klee_pop_art_jump: { title: "波普艺术", char: "可莉", tags: ["波普", "漫画", "半调"], order: 26 },
  krea2_27_klee_pixel_art_meadow: { title: "像素游戏", char: "可莉", tags: ["像素", "游戏", "复古"], order: 27 },
  krea2_28_kokomi_topdown_floating_sea: { title: "正上方俯拍漂浮", char: "心海", tags: ["俯拍", "海面", "漂浮"], order: 28 },
  krea2_29_kokomi_underwater_from_below: { title: "水下仰拍", char: "心海", tags: ["水下", "仰拍", "光束"], order: 29 },
  krea2_30_kokomi_porcelain_bluewhite: { title: "青花瓷", char: "心海", tags: ["青花瓷", "瓷器", "纹样"], order: 30 },
  krea2_31_kokomi_silhouette_giant_moon: { title: "巨月剪影", char: "心海", tags: ["剪影", "巨月", "夜海"], order: 31 },
  krea2_32_nilou_baroque_oil: { title: "巴洛克油画", char: "妮露", tags: ["油画", "巴洛克", "明暗"], order: 32 },
  krea2_33_nilou_artdeco_poster: { title: "Art Deco 海报", char: "妮露", tags: ["海报", "装饰艺术", "几何"], order: 33 },
  krea2_34_nilou_graffiti_mural: { title: "街头涂鸦墙", char: "妮露", tags: ["涂鸦", "街头", "喷漆"], order: 34 },
  krea2_35_nilou_double_exposure: { title: "双重曝光", char: "妮露", tags: ["双重曝光", "叠影"], order: 35 },
  krea2_36_nahida_chalkboard_chalk: { title: "黑板粉笔画", char: "纳西妲", tags: ["粉笔", "黑板", "手绘"], order: 36 },
  krea2_37_nahida_watercolor_worldtree: { title: "水彩世界树", char: "纳西妲", tags: ["水彩", "世界树", "星空"], order: 37 },
  krea2_38_nahida_risograph_print: { title: "Riso 双色印刷", char: "纳西妲", tags: ["印刷", "双色", "颗粒"], order: 38 },
  krea2_39_nahida_terrarium_macro: { title: "玻璃生态瓶微距", char: "纳西妲", tags: ["微距", "生态瓶", "玻璃"], order: 39 },
};

/** 从提示词文本里自动识别角色（用于没有覆盖表条目的新图片）。 */
export const CHAR_RULES: Array<[RegExp, string]> = [
  [/raiden\s*shogun|雷电影/i, "雷电影"],
  [/nahida|纳西妲/i, "纳西妲"],
  [/klee/i, "可莉"],
  [/sangonomiya\s*kokomi|kokomi|心海/i, "心海"],
  [/nilou|妮露/i, "妮露"],
  [/mona\s*\\?\(|mona\b|莫娜/i, "莫娜"],
  [/genshin\s*impact/i, "原神"],
];
