# Gomi Gacha 架构

React + Vite 静态网页。生产环境通过同一站点提供应用、模型和 WebAssembly。相机、图像处理、卡面绘制与存储均在浏览器内完成。

| 环节 | 数据与实现 |
| --- | --- |
| 获取 | `src/camera/` 将固定方形取景框映射到视频像素，生成 JPEG 后释放摄像头。`src/images/prepareImage.js` 保持导入图像比例，最长边缩至 1024 像素。 |
| 自动分离 | `src/images/autoSegment.js` 按需加载 U²-NetP、NanoDet 和 ONNX Runtime Web WASM。显著性掩模优先保留靠近中心的连通区域。检测到并排瓶或明显偏离主体的碗时，用检测框约束掩模，再应用到原照片。检测失败仍可使用显著性掩模。显著性模型不可用或未找到主体时，尝试基于颜色与位置的轻量分离。 |
| 纠正 | `SelectSubject.jsx` 提供点选、描边和整图。点击主色后，连通区域增长并填补被轮廓包围的印字。描边按手动多边形裁切，整图复用原 Blob。 |
| 卡面 | `renderCard.js` 绘制底板、轮廓投影与 960 × 1200 PNG，保留独立底板和主体图层。`FloatingCard.jsx` 把稳定视口内的触点归一化，每帧最多更新一次倾角、位移和箔光，松手、离开或取消时复位。CSS 保留竖向滚动与减动偏好。 |
| 收藏 | `storage/cards.js` 用 IndexedDB 存透明主体 Blob、PNG、名称和时间。卡册 PNG 作缩略图。打开时由保留的主体重建可互动卡面。保存等到事务提交后显示反馈。临时对象 URL 在替换或卸载时释放。 |
| 路径 | `App.jsx` 管理拍照、自动出卡、纠正与卡册。已收藏卡可以从卡册打开，也支持刷新当前卡片。未收藏的草稿保存在当前页面内存中。 |

参考 Holo Card Pack 源码里的稳定触点坐标、归一化 X/Y 倾斜、释放复位和手机只在交互期间更新箔光。这里用自己的底板、素材和 CSS 动画实现，通过按需调度处理触点，闲置时无逐帧动画更新。 [参考源码](https://github.com/akasakariko/frontend-components/tree/main/holo-card-pack)

[U²-NetP 模型来源和校验值](src/images/U2NET-MODEL.txt) · [NanoDet 模型来源和校验值](src/images/NANODET-MODEL.txt) · [U²-NetP 许可](src/images/U2NET-LICENSE.txt) · [NanoDet 许可](src/images/NANODET-LICENSE.txt) · [测试照片作者、许可和轮廓](tests/fixtures/packaging/manifest.json) · [实测脚本](scripts/benchmark-packaging.mjs)
