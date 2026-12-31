// Translate fixed UI copy only. Keep field values and lesson content independent.
export const isEnglish = () => localStorage.getItem("language") === "en";
const pairs = `静雅棋境|JingYaChess
静雅棋境 1.10.0 · 国际象棋教学|JingYaChess 1.10.0 · Chess teaching
棋谱分析|Game analysis
战术习题|Tactics
棋谱库|Library
存入棋谱库|Store
导出教案|Export lesson
章节|Chapters
教案习题|Exercises
讲义与注释|Notes
新建|New
打开|Open
保存|Save
导出图片|Image
全屏教学|Present
设置|Settings
棋盘设置|Settings
使用帮助|Help
新建棋局|New game
打开 PGN、FEN 或 CRPOS|Open PGN, FEN or CRPOS
另存到本地|Save as
另存完整教案|Export lesson
当前局面|Position
截图识别|Scan
复制|Copy
复制 FEN|Copy FEN
粘贴导入|Paste
导出局面|Export
从截图摆棋|Import screenshot
国际象棋棋盘|Chessboard
当前 FEN|Current FEN
粘贴图片、拖入文件或框选屏幕棋盘|Paste, drop or capture a board image
棋谱|Moves
摆棋|Setup
分析|Engine
整盘|Review
起始局面|Start
初始局面|Initial position
上一步|Back
下一步|Next
当前路线末尾|End of line
白方|White
黑方|Black
白方走|White to move
黑方走|Black to move
行棋中|To move
被将军|Check
翻转|Flip
翻转棋盘|Flip board
音效开|Sound on
音效关|Sound off
白方在下|White below
黑方在下|Black below
备课|Prepare
摆棋模式|Setup
自由教学 · 非标准局面|Nonstandard position
演示不改变原谱|Original game preserved
移动|Move
擦除|Erase
清空|Clear
初始|Reset
行棋方|Turn
过路格|En passant
易位权|Castling
回合|Move
半回合|Halfmove
返回原谱|Return
开始走棋|Play
在棋盘上走出第一步|Make your first move
载入示例棋谱  ›|Load sample game  ›
双列|Columns
树形|Tree
连续|Inline
图形|Figurines
中文|Chinese
右键管理此步|Right-click for options
提升为主线|Promote
删除|Delete
取消|Cancel
确定|OK
完成|Done
关闭|Close
知道了|Got it
继续|Continue
返回|Back
重置|Reset
清除|Clear
界面主题|Theme
经典深色|Dark
浅色|Light
深蓝|Navy
暖色|Warm
跟随系统|System
棋盘配色|Board colors
原木|Wood
森林|Forest
海蓝|Ocean
灰岩|Slate
丁香|Lilac
自选|Custom
浅格|Light
深格|Dark
棋子样式|Pieces
经典|Classic
扁平|Flat
粗轮廓|Bold
卡通|Cartoon
移动动画|Animation
合法走法提示|Show legal moves
显示坐标|Coordinates
走棋音效|Move sounds
教学|Teach
退出教学|Exit
走棋|Move
箭头|Arrow
圆圈|Circle
高亮|Highlight
手写|Pen
棋盘手写|Board pen
橡皮|Eraser
激光笔|Laser
窗口白板|Whiteboard
白板|Whiteboard
图层|Layers
颜色|Color
纯棋盘|Board
书签|Bookmarks
添加书签|Add bookmark
教学起点|Lesson start
设教学起点|Set starting point
回教学起点|Go to starting point
上一章|Previous chapter
下一章|Next chapter
载入课堂示例|Sample lesson
课堂示例|Demo lesson
还原原谱|Restore original
保留演示|Keep demo
另存副本|Save a copy
讲义|Notes
撤销|Undo
重做|Redo
撤销标记|Undo mark
重做标记|Redo mark
清空本步|Clear marks
快捷键|Shortcuts
章节目录|Chapters
新建章节|New chapter
本地棋谱库|Local library
批量导入 PGN|Import PGN
备份与设置|Backup and settings
＋ 新建目录|＋ New folder
目录移入回收站|Delete folder
管理|Manage
上一页|Previous
下一页|Next
全部|All
收藏|Favorites
最近|Recent
回收站|Trash
教师备注|Teacher notes
图片|Image
局面图|Position
启动或关闭本地引擎|Toggle local engine
整盘分析与报告|Game review and report
整盘分析|Game review
分析选项|Engine settings
选项|Options
暂停|Pause
停止|Stop
关闭引擎|Stop engine
开始分析|Start review
重新分析|Analyze again
深度|Depth
限时|Time limit
主线|Main line
双方|Both
节能|Eco
均衡|Balanced
高性能|Performance
自定义|Custom
选择图片|Open image
粘贴图片|Paste image
区域截图|Capture area
自动定位|Auto-detect
重新框选|Crop again
导入|Import
导入局面|Import position
方向|Orientation
全屏|Full screen
新建棋局|New game
棋谱名称|Game name
我的棋谱|My game
未命名|Untitled
未命名棋局|Untitled game
发现未正常退出的会话|Previous session interrupted
恢复上次的标签页、章节与备课修改？|Restore the previous tabs, chapters and edits?
恢复|Restore
我的教案|My lesson
拖入棋盘截图，或按 Ctrl+V 粘贴|Drop a board screenshot or press Ctrl+V
PNG / JPEG / BMP / WebP　·　正视二维棋盘|PNG / JPEG / BMP / WebP · Flat 2D boards
已申请和棋|Draw claimed
黑方将死获胜|Black wins by checkmate
白方将死获胜|White wins by checkmate
逼和|Stalemate
子力不足 · 和棋|Insufficient material
三次重复|Threefold repetition
50 回合规则|50-move rule
五次重复 · 和棋|Draw by fivefold repetition
75 回合规则 · 和棋|Draw by 75-move rule
确认和棋|Claim draw
结束当前路线并记录和棋结果？|End this line and record the draw?
这一步不合法|Illegal move
对局已结束，可回退或新建棋局|Game over. Step back or start a new game.
兵升变 · 选择棋子|Choose a promotion piece
局面可用，可从这里开始新棋谱。|Ready to play from this position.
空棋盘|Empty board
双方各需要一个王|Each side needs one king
非行棋方正在被将军|The side that just moved is in check
兵不能停在底线|Pawns cannot occupy the first or last rank
请检查棋子位置和行棋方|Check the position and side to move
子力或将军状态不符合规则|Invalid material or check
过路兵目标格与局面不符|Invalid en passant square
标准易位需要王和车在原始位置|Castling requires the king and rook on their original squares
易位权与王或车的位置不符|Invalid castling rights
从此局面开始|Start from this position
新建棋谱|New game
棋局名称|Game name
导入标注局面|Import annotated position
将替换当前摆棋草稿。|This will replace the current setup.
已恢复带标记的摆棋局面|Annotated position restored
请先退出课堂演示|Exit classroom mode first
请输入棋谱或局面|Enter a game or position
请使用单盘棋谱|Use a single game
导入自由教学局面|Import nonstandard position
已进入自由教学模式|Free demonstration enabled
已保存棋谱与所有变例|Game and variations saved
已复制当前局面 FEN|FEN copied
导入棋谱或局面|Import game or position
橡皮擦|Eraser
擦除窗口白板|Erase whiteboard
擦除棋盘手写和标记|Erase ink and marks
自由演示|Free demonstration
临时摆棋|Temporary setup
课堂演示 · 已修改|Teaching · Edited
课堂演示|Teaching
激光笔颜色|Laser color
标记与画笔颜色|Marks and pen
绿色|Green
红色|Red
蓝色|Blue
黄色|Yellow
消失时间 ms|Fade time (ms)
画笔|Pen
不透明度|Opacity
图层管理|Layers
箭头与标记|Arrows and marks
显隐|Toggle visibility
隐藏引擎推荐箭头|Hide engine arrows
显示引擎推荐箭头|Show engine arrows
橡皮也擦标记|Erase marks too
橡皮只擦手写|Erase ink only
清空本步和窗口白板|Clear move and whiteboard
白板临时显示，不随棋谱保存。|Whiteboard notes are temporary.
摆棋时请先返回棋谱|Return to the game first
局面书签|Position bookmarks
填写书签名称|Bookmark name
保存到棋步|Save to move
设置教学起点|Set lesson start
编辑当前书签|Edit bookmark
添加当前书签|Bookmark position
编辑本步讲义|Edit move notes
自由演示 · 任意移子|Move pieces freely
结束自由演示|End demonstration
另存课堂副本|Save class copy
教学显示设置|Display settings
自定义快捷键|Keyboard shortcuts
课堂模式|Classroom
备课模式|Preparation
标准|Normal
大号|Large
超大|Extra large
坐标字号|Coordinate size
棋谱字号|Move list size
讲义字号|Notes size
左侧|Left
右侧|Right
顶部|Top
底部|Bottom
工具栏位置已锁定|Toolbar locked
工具栏已解锁|Toolbar unlocked
导出棋盘图片|Export board image
解锁位置|Unlock
锁定位置|Lock
横向 / 纵向|Horizontal / vertical
折叠工具栏|Collapse toolbar
拖动并吸附到四边|Drag to dock
颜色、线宽与透明度|Color, width and opacity
清空本步标记和窗口白板|Clear marks and whiteboard
更多教学工具|More teaching tools
回起点|Go to start
书签与起点|Bookmarks
保存课堂副本|Save class copy
结束课堂演示|End presentation
手动|Manual
选择目录|Choose folder
保存到本地棋谱库|Save to library
教案名称|Lesson title
标签|Tags
目录|Folder
开局、初级、周六班|Opening, beginner, Saturday
默认目录|Default folder
搜索名称、标签、棋手、赛事、开局|Search lessons, tags, players, events or openings
时间|Date
名称|Name
展开|Expand
收起|Collapse
移除所选目录及子目录|Remove folder and subfolders
改名 / 移动|Rename / move
棋谱库设置|Library settings
启动|Startup
初始棋盘|Initial board
上次会话|Last session
棋谱库首页|Library home
每份教案历史数量|Versions per lesson
切换目录|Change folder
全库备份|Back up library
恢复备份|Restore backup
全库备份已保存|Library backup saved
全选匹配|Select matches
下一批|Next batch
导入已选|Import selected
单开|Open
关闭标签|Close tab
放弃并关闭|Discard and close
完整教案已另存|Lesson exported
已经是第一章|First chapter
已经是最后一章|Last chapter
重置全课|Reset lesson
从其他标签添加|Add from tab
复制本章|Duplicate
添加章节|Add chapter
改名|Rename
章节名称|Chapter name
删除章节|Delete chapter
章节讲义与棋步注释|Chapter notes and comments
教师备注 · 全屏教学隐藏|Private notes (hidden in class)
棋步评价|Move rating
无|None
应用到本章|Apply to chapter
标题|Title
正文|Text
加粗|Bold
列表|List
大字|Large
小字|Small
强调|Emphasis
还原|Restore
请先走棋或打开一盘棋谱|Play a move or open a game first
每局面限时（秒）|Seconds per position
路线|Lines
主线及全部变例|Main line and variations
至|to
跳过已有评价，接续未完成的走法|Skip moves already reviewed
全部已评走法|All reviewed moves
仅主线|Main line only
最近一次|Last review
导出 TXT|Export TXT
评价与准确率算法|How ratings work
走法与评价|Moves and ratings
只看关键点|Key moves only
已导出|Exported
终局|Game over
人工覆盖评级|Override rating
继续显示|Show more
已暂停|Paused
正在分析…|Analyzing…
插入|Insert
加入当前棋谱变例|Insert variation
插入至此步|Insert to this move
请在备课区的合法棋局中分析|Choose a legal position outside classroom mode
分析中|Analyzing
线程|Threads
缓存 MiB|Hash (MiB)
深度上限|Max depth
每局面限时 ms|Time (ms)
推荐路线数|Lines
推荐箭头|Arrows
白方评分条|Eval bar
分数|Score
将杀提示|Mate
分析深度|Depth
推荐路线|Lines
已吃棋子|Captures
子力差|Material
开局名称|Opening
性能|Profile
选择 UCI 程序|Select UCI engine
恢复内置|Use bundled engine
应用|Apply
选图片|Open image
本地处理 · 不上传图片|Local processing only
删除自存样式|Delete profile
原图|Source
识别结果|Result
核对棋子|Check pieces
确认单格|Verify square
图片方向|Image orientation
适配其他棋子样式|Add a piece style
采样初始局面|Sample start
清除采样|Clear sample
样式名称|Style name
保存样式|Save style
拖框选棋盘|Outline the board
原图对照|Compare
取消框选|Cancel crop
自动匹配|Auto
通用模板|Standard
本次采样|Current sample
保存失败，请检查可用空间|Save failed. Check disk space.
请检查半回合与回合数|Check move counters
标准局面 · 将在新标签开始走棋|Ready to open in a new tab
空格|Empty
正在读取图片…|Loading image…
截图识别 · 离线核对|Check screenshot offline
确认导入新标签|Open in a new tab
确认删除|Confirm deletion
请先完成框选|Finish cropping first
已导入截图局面|Position imported
已导入自由教学局面|Demonstration imported
进出全屏教学|Toggle presentation
翻页笔后退|Presenter back
翻页笔前进|Presenter forward
上一变例|Previous variation
下一变例|Next variation
另存棋谱|Save game as
粘贴棋谱|Paste game
棋盘＋棋谱|Board and moves
棋盘＋讲义|Board and notes
导出完整教案|Export lesson
恢复默认|Reset
请按键…|Press a key…
已恢复默认快捷键|Shortcuts reset
图片预览|Preview
题目文字（可选）|Optional caption
像素宽|Width (px)
复制图片|Copy image
保存 PNG|Save PNG
图片已复制，可直接粘贴|Image copied
已保存高清 PNG|PNG saved
我已核对棋子、方向、行棋方和局面信息|I checked the pieces, orientation, side to move and position details
选棋子再点格子放置，右键擦除。橙框请重点核对。|Pick a piece and click a square. Right-click to clear. Check orange squares.
先导入同一主题的标准开局截图，核对框选和方向后采样，再导入目标图。可命名保存到本机。只存棋子特征，不保存截图。|Sample the starting position in the same style, then open the target image. Only piece features are saved.
评分以白方为正。评分条为局面优势示意，不代表胜率。自选 UCI 程序仅本次启动有效。|Positive scores favor White. The bar shows evaluation, not win probability. Custom engines apply to this session only.
接管实时引擎，用双线比较。覆盖所选走法的引擎评价，保留人工评级和原注释。切换棋局、摆棋或上课时停止。可用 Ctrl+S 保存已完成部分。|Review replaces live analysis and compares two lines. Existing manual grades and comments are kept. Changing games, editing the position or presenting stops review. Save progress with Ctrl+S.`;
const dictionary = new Map(pairs.split("\n").map((l) => l.split("|")));
export function tr(value) {
  if (!isEnglish() || typeof value !== "string") return value;
  if (dictionary.has(value)) return dictionary.get(value);
  const parts = value.split("  ");
  return parts.length === 2 && dictionary.has(parts[0])
    ? dictionary.get(parts[0]) + "  " + parts[1]
    : value;
}
const bindings = [];
export function bindControls(container, persistent = false) {
  function bind(node, key) {
    const source = node[key],
      text = source?.trim();
    if (
      !text ||
      (!dictionary.has(text) && !dictionary.has(text.split("  ")[0]))
    )
      return;
    if (
      node.parentElement?.tagName === "OPTION" &&
      !node.parentElement.hasAttribute("value")
    )
      node.parentElement.value = text;
    let last = source;
    const apply = () => {
      if (node[key] === last || node[key] === source)
        node[key] = last = source.replace(text, tr(text));
    };
    if (persistent) bindings.push(apply);
    apply();
  }
  for (const el of container.querySelectorAll(
    "button,label,option,strong,small,span,div.row,summary,#scanEmpty,#scanRights,th,h3,header strong,[title],input[placeholder],title",
  )) {
    if (
      el.closest(
        "[contenteditable],#files,#moves,#tactics,#comment,#name,#lessonText,.catalogRow,textarea",
      )
    )
      continue;
    for (const n of el.childNodes) if (n.nodeType === 3) bind(n, "nodeValue");
    if (el.title) bind(el, "title");
    if (el.placeholder) bind(el, "placeholder");
  }
}
export function applyLanguage() {
  window.desk?.language?.(isEnglish());
  document.documentElement.lang = isEnglish() ? "en" : "zh-CN";
  for (const action of bindings) action();
  document.body.classList.toggle(
    "hideTactics",
    localStorage.hideTactics === "yes",
  );
  window.dispatchEvent(new Event("preferences"));
}
export function languageOptions() {
  return (
    '<label class="row">语言 / Language<select id="language"><option value="zh-CN">简体中文</option><option value="en">English</option></select></label><label class="row">' +
    (isEnglish() ? "On startup" : "启动页面") +
    '<select id="startup"><option value="game">棋谱分析</option><option value="tactics">战术习题</option><option value="last">' +
    (isEnglish() ? "Last module" : "上次模块") +
    '</option></select></label><label class="row">' +
    (isEnglish() ? "Tactics opens" : "题库启动目录") +
    '<select id="tacticsStart"><option value="last">' +
    (isEnglish() ? "Last folder" : "上次目录") +
    '</option><option value="all">' +
    (isEnglish() ? "All puzzles" : "全部习题") +
    '</option><option value="stars">' +
    (isEnglish() ? "Favorites" : "我的收藏") +
    '</option></select></label><label class="row">' +
    (isEnglish() ? "Show Tactics" : "显示战术习题入口") +
    '<input type="checkbox" id="showTactics"></label>'
  );
}
export function setupLanguage(redraw) {
  const el = (k) => document.getElementById(k);
  el("language").value = isEnglish() ? "en" : "zh-CN";
  el("startup").value = localStorage.startup || "game";
  el("tacticsStart").value = localStorage.tacticsStart || "last";
  el("tacticsStart").onchange = (e) => {
    localStorage.tacticsStart = e.target.value;
  };
  el("showTactics").checked = localStorage.hideTactics !== "yes";
  el("language").onchange = (e) => {
    localStorage.language = e.target.value;
    el("modal").close();
    applyLanguage();
    redraw();
  };
  el("startup").onchange = (e) => {
    localStorage.startup = e.target.value;
  };
  el("showTactics").onchange = (e) => {
    localStorage.hideTactics = e.target.checked ? "no" : "yes";
    applyLanguage();
  };
}
