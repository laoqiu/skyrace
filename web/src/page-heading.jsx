export const pages = {
  '': '观赛大厅',
  create: '我的战机',
  free: '自由赛',
  leaders: '排行榜',
};

export function PageHeading({ page, subtitle, children }) {
  return (
    <div className="lineup page-heading">
      <div>
        <h1>{pages[page]}</h1>
        <p>{subtitle}</p>
      </div>
      {children}
    </div>
  );
}
