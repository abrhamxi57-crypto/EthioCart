import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-[#E4E4E0] bg-[#FFFFFF] mt-20">
      <div className="max-w-[1360px] mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
        <div className="md:col-span-2">
          <Link to="/" className="text-base font-bold tracking-tight text-[#141514]">
            EthioCart
          </Link>
          <p className="text-[#5A5D5A] mt-3 max-w-md leading-relaxed">
            Ethiopian traditional attire and cultural craft reconstructed into true-scale interactive 3D models. Try garments on a 3D model, inspect weave details, and pay in Ethiopian Birr (ETB).
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-[#141514] mb-3">Storefront</h3>
          <ul className="space-y-2 text-[#5A5D5A]">
            <li>
              <Link to="/products" className="hover:text-[#141514]">
                All Cultural Products
              </Link>
            </li>
            <li>
              <Link to="/categories/traditional-clothing" className="hover:text-[#141514]">
                Traditional Clothing
              </Link>
            </li>
            <li>
              <Link to="/categories/coffee-ceremony" className="hover:text-[#141514]">
                Coffee & Ceremony
              </Link>
            </li>
            <li>
              <Link to="/categories/woven-homeware" className="hover:text-[#141514]">
                Woven & Artisan Home
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-semibold text-[#141514] mb-3">Account & Operations</h3>
          <ul className="space-y-2 text-[#5A5D5A]">
            <li>
              <Link to="/account" className="hover:text-[#141514]">
                Customer Account
              </Link>
            </li>
            <li>
              <Link to="/orders" className="hover:text-[#141514]">
                Order Tracking
              </Link>
            </li>
            <li>
              <Link to="/wishlist" className="hover:text-[#141514]">
                Saved Wishlist
              </Link>
            </li>
            <li>
              <Link to="/admin/reconstruction" className="hover:text-[#141514]">
                3D Reconstruction Studio
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#E4E4E0]">
        <div className="max-w-[1360px] mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5A5D5A]">
          <span>© {new Date().getFullYear()} EthioCart 3D Commerce. Addis Ababa · Gondar · Hawassa.</span>
          <span>ETB Birr Payments · Interactive 3D Try-On</span>
        </div>
      </div>
    </footer>
  );
}
