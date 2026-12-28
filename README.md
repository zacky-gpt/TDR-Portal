# TDR Portal

[TDR Portal で冒険を選ぶ](https://zacky-gpt.github.io/TDR-Portal/)

| 作品 | 遊び方 | 保存 |
| --- | --- | --- |
| [TDR-Hex　深淵の迷宮](https://zacky-gpt.github.io/TDR-Portal/hex/) | 3人のパーティーで地下10階へ。クリック・タップで操作 | 同じブラウザに通常・ハード別で自動保存 |
| [TDR-Origin　潮鐘の街](https://zacky-gpt.github.io/TDR-Portal/origin/) | 干潮区を遊べる試作版。PCのキーボードとマウスで操作 | ページを離れると初期化 |

## プレイ前に

- 操作方法はポータル上部の「プレイガイド」で確認できます。
- 旧版のHexを同じ端末・同じブラウザで zacky-gpt.github.io から遊んでいた場合、保存領域を共有します。旧版と同時に進めると、一方がもう一方の進行を上書きするためご注意ください。
- ブラウザのサイトデータを消去すると、Hexのセーブも失われます。

## 配信構成

GitHub Pages の main ブランチ直下から配信する静的サイトです。ビルドや外部APIは不要です。手元で確認するには、このディレクトリで `python3 -m http.server 3000 --bind 127.0.0.1` を実行し、`http://127.0.0.1:3000/` を開きます。ローカルでのセーブは公開サイトとは別です。
