import { BuildingIcon } from './Icons';

export function EmptyState({ title, description, action, icon }) {
  return (
    <div className="flex flex-col items-center justify-center border-y border-[#DED8CA] bg-[#F1EDE4]/45 px-6 py-16 text-center">
      <div className="flex h-11 w-11 items-center justify-center border border-[#E7D6B1] bg-[#F6EFE2] text-[#936F2B]">
        {icon || <BuildingIcon className="h-5 w-5" />}
      </div>
      <h3 className="mt-5 font-serif text-2xl font-medium text-[#181A1C]">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-[#57595D]">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
