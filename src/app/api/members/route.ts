import { NextRequest, NextResponse } from 'next/server';
import prisma from "@/lib/prisma";
import { hash } from 'bcryptjs';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const user = session?.user as any;
    const role = user?.role;
    const userId = user?.id;
    const isAdmin = role === 'ADMIN';

    // Only Admin can list all members (Viewer is now blocked)
    if (!isAdmin) {
      // If regular user or viewer, they can only see their own profile info
      const me = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true, role: true }
      });
      return NextResponse.json(me ? [me] : []);
    }

    const members = await prisma.user.findMany({
      where: { role: { in: ['MEMBER', 'VIEWER', 'ADMIN'] } },
      orderBy: { createdAt: 'desc' }
    });
    return NextResponse.json(members);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const isAdmin = user?.role === 'ADMIN';

    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const body = await req.json();
    const { name, email, role, password } = body;
    if (typeof password !== 'string' || password.trim().length < 8) {
      return NextResponse.json({ error: 'أدخل كلمة مرور من 8 أحرف على الأقل' }, { status: 400 });
    }

    const hashedPassword = await hash(password, 10);

    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        role: role || 'MEMBER',
        password: hashedPassword
      },
      select: { id: true, name: true, email: true, role: true }
    });

    return NextResponse.json(newUser);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const isAdmin = user?.role === 'ADMIN';

    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const body = await req.json();
    const { id, role, name, email, password } = body;
    if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

    const updateData: any = { role, name, email };
    
    if (password) {
      if (typeof password !== 'string' || password.trim().length < 8) {
        return NextResponse.json({ error: 'أدخل كلمة مرور من 8 أحرف على الأقل' }, { status: 400 });
      }
      updateData.password = await hash(password, 10);
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
      select: { id: true, name: true, email: true, role: true },
    });

    return NextResponse.json(updatedUser);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const isAdmin = user?.role === 'ADMIN';

    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

    if (id === user.id) {
      return NextResponse.json({ error: 'Cannot delete yourself' }, { status: 400 });
    }

    await prisma.user.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
