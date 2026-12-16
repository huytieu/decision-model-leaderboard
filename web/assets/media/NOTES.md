# Media thumbnails for the office rooms

Each file is a small WebP (at most 160 px on the long side) of an item in `data/room-items.json`. A video is stored as a strip of 6 frames taken at even points in the clip, 160 px wide per frame. The full-size files stay out of the repository.

| Folder | Source dataset | Licence and attribution |
|---|---|---|
| `trust-and-safety/` | COCO 2017 validation, via `detection-datasets/coco` on Hugging Face | Annotations CC BY 4.0 (COCO Consortium). Images come from Flickr under the licence each photographer chose; see https://cocodataset.org/#termsofuse |
| `online-shop/` | Fashion Product Images (Small) by Param Aggarwal, via `ashraq/fashion-product-images-small` | MIT, as listed on the Kaggle dataset page `paramaggarwal/fashion-product-images-small` (checked 2026-12-10) |
| `accounting-firm/inv-*` | `katanaml-org/invoices-donut-data-v1` | MIT. The invoices are synthetic: generated names, addresses and amounts |
| `accounting-firm/cord-*` | CORD v2 receipts, `naver-clova-ix/cord-v2` (Park et al., 2019) | CC BY 4.0 |
| `accounting-firm/arxiv-*` | Page 1 of arXiv papers | CC BY 4.0, per paper (licence stored on each item) |
| `accounting-firm/coco-*` | COCO 2017 validation | As for `trust-and-safety/` |
| `marketing-studio/` | UCF101 action clips (Soomro et al., 2012), via `sayakpaul/ucf101-subset` | Apache-2.0 on the Hugging Face card |

The `/hotdog/` page uses 60 more COCO 2017 validation photos in `web/assets/hotdog/` (480 px WebP), under the same terms as `trust-and-safety/`.

Food-101 photos were not used: the dataset card lists the licence as unknown.
