---
title: Qwen3.5-27B 动态量化模型的FPGA加速方案
date: "2026-12-06"
tags:
  - LLM
  - 加速器
  - Transformer
katex: false
draft: false
categories:
  - Transformer
description: 模型部署
cover: /assets/images/fixed/屏幕截图-2026-12-07-005343-1796576041289-4a4512.png
---

## 一、总体架构设计
<figure class="article-figure" id="figure-1">
  <img src="/assets/images/posts/%E5%B1%8F%E5%B9%95%E6%88%AA%E5%9B%BE-2026-12-06-235510-1796572580172-eec4ad.png" alt="总体架构设计（草图）" loading="lazy">
  <figcaption>图 1　总体架构设计（草图）</figcaption>
</figure>

由于我尚未有过部署实践，这个架构只是根据理解在初期绘制的，后续根据实际情况调整。
比如PC与FPGA间index/token的传输就有各种选择，我的草图里选择将softmax/采样放在FPGA上实现，这样就只需要传回采样后的index，不然得传回LM outputs，缺点是DDR得存储一个248,320 x 5120 大小的嵌入表。

## 二、Qwen3.8-27B 模型
### 2.1 核心架构
<figure class="article-figure" id="figure-2">
  <img src="/assets/images/posts/%E5%B1%8F%E5%B9%95%E6%88%AA%E5%9B%BE-2026-12-06-235521-1796572580146-f86546.png" alt="主干网络" loading="lazy">
  <figcaption>图 2　主干网络</figcaption>
</figure>

### 2.2 模型特点

1. Qwen3.5-27B为纯稠密全激活结构；

2. 使用混合注意力结构，里面引入了SSM线性注意力层，层内通过门控Delta网络来对若干固定维度（128x128）的状态矩阵进行更新，代替传统注意力层里KV cache；

3. 带可选MTP层，decode每次推理可以吐出多个token（上面主干网络未画）

### 2.3 模型参数信息

<figure class="article-figure" id="figure-3">
  <img src="/assets/images/posts/%E5%B1%8F%E5%B9%95%E6%88%AA%E5%9B%BE-2026-12-07-003810-1796575223936-b99a20.png" alt="模型参数信息（截自 Hugging Face）" loading="lazy">
  <figcaption>图 3　模型参数信息（截自 Hugging Face） <a href="#五参考与文档" aria-label="参考文献 1">[1]</a></figcaption>
</figure>

## 三、模型中两种注意力层
<figure class="article-figure" id="figure-4">
  <img src="/assets/images/posts/%E5%B1%8F%E5%B9%95%E6%88%AA%E5%9B%BE-2026-12-06-235538-1796572580113-b56f21.png" alt="Gated DeltaNet 线性注意力层" loading="lazy">
  <figcaption>图 4　Gated DeltaNet 线性注意力层</figcaption>
</figure>

<figure class="article-figure" id="figure-5">
  <img src="/assets/images/posts/%E5%B1%8F%E5%B9%95%E6%88%AA%E5%9B%BE-2026-12-06-235549-1796572580081-bd0940.png" alt="Gated Attention 注意力层" loading="lazy">
  <figcaption>图 5　Gated Attention 注意力层</figcaption>
</figure>

## 四、模型中的FFN层
<figure class="article-figure" id="figure-6">
  <img src="/assets/images/posts/%E5%B1%8F%E5%B9%95%E6%88%AA%E5%9B%BE-2026-12-06-235556-1796572580051-f86a14.png" alt="FFN 层结构" loading="lazy">
  <figcaption>图 6　FFN 层结构</figcaption>
</figure>

## 五、参考与文档
<ol class="article-references">
  <li id="reference-1"><a href="https://huggingface.co/Qwen/Qwen3.5-27B">Qwen / Qwen3.5-27B 模型主页</a><span>Hugging Face</span></li>
  <li id="reference-2"><a href="https://github.com/YangHong7/-/blob/main/Qwen3.5-27B%E5%8A%A0%E9%80%9F%E6%96%B9%E6%A1%88.pdf">Qwen3.5-27B 加速方案（PDF）</a><span>YangHong7 · GitHub</span></li>
</ol>
