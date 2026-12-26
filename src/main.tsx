import { prepare } from './handover';

// Máy vừa chuyển sang Gantto Admin thì cài đặt và phiên đăng nhập phải có mặt trước khi các phần khác đọc tới.
void prepare().catch(() => {}).then(() => import('./root'));
