# TerraLuna

![Stone Badge](https://stone.professorlee.work/api/stone/nyanpasu-louis/TerraLuna)

地球与月球的交互式光照工作台。两幅墨卡托地图、两个可旋转的正交光球和右侧参数分析器共享同一次天文计算。应用在浏览器本地运行，生产版本不依赖在线星历、地图服务或字体服务。

## 来源与许可

从用户指定的参考工程复用并调整了天文级数、IAU 姿态、投影、地月矢量数据、光球材质和回归检查。工作台布局、双模式输入、时间转换、参数注册表与分析器在本项目实现。

| 数据 | 来源与许可记录 |
| --- | --- |
| 海岸线与湖泊 | [Natural Earth 1:50m](https://www.naturalearthdata.com/)，公有领域。 |
| 月海 | [USGS Unified Geologic Map of the Moon](https://doi.org/10.3133/sim3466)，参考工程提取 Em、Im1、Im2 单元，公有领域。 |
| 撞击坑 | 参考工程从 [LunarMap](https://github.com/leggo15/LunarMap) 整理，原 README 标为 USGS 公有领域衍生数据。 |
| 模型核对 | [Astronomy Engine](https://github.com/cosinekitty/astronomy)，MIT，仅用于测试。 |
| 字体与代码 | 使用工作区提供的字体。参考工程未附项目级 LICENSE，字体目录也未附完整再分发授权文本；对外再分发前需核实相应权利。npm 依赖保留各自的许可证。 |

## 已知限制

天文读数面向教学。未计算日月食阴影、地形遮挡、大气折射或实时地球定向参数。正午模式忽略偏心率、物理天平动和月球自转轴与轨道法线之间的夹角。真实模式的逐时月面姿态未通过独立高精度定向星历标定。
