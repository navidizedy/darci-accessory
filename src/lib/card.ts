export type CardProduct = {
  id: number;
  slug: string;
  name: string;
  price: number;
  salePrice: number | null;
  stock: number;
  images: string[];
  categoryName: string | null;
};

export function toCard(
  p: CardProduct & { isActive?: boolean } & Record<string, unknown>,
): CardProduct {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.price,
    salePrice: p.salePrice,
    // محصول ناموجود همیشه با موجودی صفر به کلاینت می‌رسد
    stock: p.isActive === false ? 0 : p.stock,
    images: p.images,
    categoryName: p.categoryName,
  };
}
