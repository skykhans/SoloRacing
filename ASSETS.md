# 北京街头美术资源

## 07 号男车手

游戏加载 `src/assets/driver.glb`。原始模型为用户提供的 `20261229144906_b6f48544.glb`。运行 `node scripts/driver.js <原始文件路径>` 可重新生成带 13 根骨骼、保留原始材质的 Draco 压缩模型。骨骼位置和蒙皮权重按该模型的 A 姿势设置。步行、上下车和驾驶动作由 `src/driver.js` 控制。

## Veloce R6

用户提供的原车文件为 `20261229145913_d4256fa4.glb`。运行 `node scripts/gt.js <原始文件路径>` 生成 `src/assets/body0.glb`。转换脚本按这辆车的轮心、车窗和门缝分离部件，保留原始颜色、法线与金属粗糙度贴图，按 2.76 米轴距对齐。游戏在装配时加入独立轮组和车牌，复用已有的车辆物理与驾驶舱。

其余三款车身和共用轮组由 `npm run assets` 生成。运行 `npm run build` 生成离线单文件 `dist/index.html`。

## 混元 3D 建模参考图

下列原图由内置 ImageGen 生成。建模参考图单独使用，游戏运行时不加载。

- `beijing-driver.png`  22 岁北京男车手，黑色碎发配银灰挑染，黑红白 07 号专业方程式连体赛车服，防火手套、薄底赛车鞋，正面全身 A 姿势，浅灰背景，无头盔。
- `gt-front.png`  红色金属漆双门 GT，前左四分之三视角，双散热口、黑色碳纤维尾翼、石墨灰分叉轮辐、红色卡钳，浅灰摄影棚，整车入镜。
- `gt-rear.png`  同款 GT 左后视角，双条 LED 尾灯、碳纤维扩散器、双边四出排气，保留前视图的车身比例和轮毂设计。

## `src/assets/sunset.png` 黄昏全景与环境反射

> A professional 360 degree panoramic HDRI environment texture for real time 3D lighting, exact equirectangular 2:1 wide landscape panoramic projection. A beautiful dramatic blue hour peach and coral sunset over a broad modern Beijing boulevard, camera at street level, realistic photography. Upper 50% is a luminous dark dusky blue violet sky with detailed wispy dramatic clouds streaked with pink, gold and fiery apricot scattered sunlit undersides, an intense golden glow from a small sun just above the distant horizon in the exact centre at x=50%, y=46%. Open flat distant horizon in the middle third of image so the sky is visible. On far left and far right thirds, landmark Beijing Guomao glass and steel skyscrapers, golden and blue windows, multiglobe Chinese street lamps, low store fronts, street trees, thin warm neon light lines, rich details for sharp reflections on a car. Bottom half dark wet empty asphalt street with subtle long streaks of reflected golden and red lights. Horizontally seamless naturalistic HDRI photo. Absolutely no cars or people or text, no logos, no lettering, no watermark, no design, no overlays. Wide aspect 2:1.

## `src/assets/beijing.png` 街头菜单概念图

> 北京国贸黄昏，右侧为黑红赛车服的 07 号男车手及红色 GT，身后为中国尊、央视总部、立交桥与华灯，湿润路面反射晚霞，左侧保留暗色菜单空间。

## `src/assets/circuits.png` 赛道选择图集

> Edit the upper-left quadrant ONLY of this original racing game 2x2 background atlas. Entire image must keep the 16:9 landscape aspect and four equal panels exactly divided at 50% horizontally and vertically, no margin, no borders. Preserve the top-right and both bottom pictures unchanged. Upper left: keep exactly this red GT, framing and angle, replace the WHOLE city, road and tower with a strikingly recognizable authentic BEIJING, China central business district nighttime cityscape from an elevated expressway racing toward Guomao. The recognizable illuminated curved-waist China Zun / CITIC Tower with its flared crown and the angular loop structure CCTV headquarters are clearly visible, stunning warm gold and ice blue glass skyscrapers, vast modern Beijing elevated expressway smooth reflective tarmac, elegant golden street lamps and horizontal red light trails. No lattice towers or antenna towers at all, no pink signage, no words or text, no flags. Same cinematic photorealism. Do not change the layout or any other panel.
