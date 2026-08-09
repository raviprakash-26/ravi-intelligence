"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, LayoutDashboard, FileText, ShoppingBag, Sparkles, LogOut, TrendingUp, MessageSquare, Mail } from "lucide-react";
import { adminSignOut } from "@/lib/admin/actions";
import { cn } from "@/lib/utils";

interface CmsLayoutProps {
  children: React.ReactNode;
}

/**
 * The CMS shell.
 *
 * This used to decide for itself whether the visitor was allowed in, by reading
 * a localStorage flag and rendering nothing when it was missing. That hid the
 * interface without protecting anything: the page had already rendered on the
 * server and fetched its content, and the flag was one console command away.
 *
 * Authorisation now happens before this component runs — the proxy turns away
 * anyone without a signed cookie, and every mutation re-checks it server-side.
 * What is left here is layout.
 */
export function CmsLayout({ children }: CmsLayoutProps) {
  const pathname = usePathname();

  const menuItems = [
    { name: "Dashboard", href: "/admin", icon: <LayoutDashboard className="h-4.5 w-4.5" /> },
    { name: "Articles", href: "/admin/articles", icon: <FileText className="h-4.5 w-4.5" /> },
    { name: "Resources", href: "/admin/resources", icon: <ShoppingBag className="h-4.5 w-4.5" /> },
    { name: "Prompts", href: "/admin/prompts", icon: <Sparkles className="h-4.5 w-4.5" /> },
    { name: "Comments", href: "/admin/comments", icon: <MessageSquare className="h-4.5 w-4.5" /> },
    { name: "Newsletter", href: "/admin/newsletter", icon: <Mail className="h-4.5 w-4.5" /> },
    { name: "SEO & Growth", href: "/admin/growth", icon: <TrendingUp className="h-4.5 w-4.5" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-zinc-100 flex flex-col md:flex-row select-none">
      
      {/* Sidebar Panel Column */}
      <aside className="w-full md:w-64 bg-zinc-900 border-r border-zinc-800 flex flex-col justify-between shrink-0">
        <div className="space-y-6 py-6 px-4">
          
          {/* Logo brand */}
          <div className="flex items-center gap-2.5 px-2 select-none border-b border-zinc-800 pb-4">
            <div className="h-8.5 w-8.5 rounded-lg bg-zinc-850 flex items-center justify-center text-blue-500 border border-zinc-700/50">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <div>
              <h4 className="font-black text-xs uppercase tracking-widest text-zinc-100">Ravi Intel</h4>
              <p className="text-[9px] text-zinc-500 font-extrabold uppercase">CMS Administrator</p>
            </div>
          </div>

          {/* Menus List */}
          <nav className="space-y-1">
            {menuItems.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer",
                    isActive
                      ? "bg-blue-600 text-white shadow-lg shadow-blue-500/10"
                      : "bg-transparent text-zinc-400 hover:bg-zinc-850 hover:text-zinc-200"
                  )}
                >
                  {item.icon}
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Footer Log Out button. A form post, so the server clears the
            cookie — signing out has to actually revoke something. */}
        <div className="p-4 border-t border-zinc-800 select-none">
          <form action={adminSignOut}>
            <button
              type="submit"
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider text-red-400 hover:bg-red-500/5 transition-all cursor-pointer border border-transparent hover:border-red-500/10"
            >
              <LogOut className="h-4.5 w-4.5" />
              <span>Log Out Panel</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Main content Area viewport */}
      <main className="flex-1 p-6 md:p-10 overflow-y-auto max-w-7xl mx-auto w-full">
        {children}
      </main>

    </div>
  );
}
