import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// GET /api/search - Global search across issues, users, and clients
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const query = searchParams.get('q')
    const limit = parseInt(searchParams.get('limit') || '10')

    if (!query || query.length < 2) {
      return NextResponse.json({
        issues: [],
        users: [],
        clients: [],
      })
    }

    // SQLite doesn't support case-insensitive mode, so we use contains
    // and do case-insensitive filtering on the application side if needed
    // For SQLite, LIKE is case-insensitive by default for ASCII characters

    // Search issues
    const issues = await prisma.issue.findMany({
      where: {
        OR: [
          { issueNumber: { contains: query } },
          { title: { contains: query } },
          { description: { contains: query } },
          { clientName: { contains: query } },
        ],
      },
      select: {
        id: true,
        issueNumber: true,
        title: true,
        status: true,
        priority: true,
        stage: true,
        clientName: true,
        createdAt: true,
      },
      take: limit,
      orderBy: { createdAt: 'desc' },
    })

    // Search users
    const users = await prisma.user.findMany({
      where: {
        OR: [
          { name: { contains: query } },
          { email: { contains: query } },
        ],
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
      },
      take: limit,
    })

    // Get unique clients from issues
    const clientIssues = await prisma.issue.findMany({
      where: {
        clientName: { contains: query },
      },
      select: {
        clientName: true,
      },
      distinct: ['clientName'],
      take: limit,
    })

    const clients = clientIssues
      .filter(i => i.clientName)
      .map(i => ({
        name: i.clientName as string,
      }))

    return NextResponse.json({
      issues,
      users,
      clients,
      totalResults: issues.length + users.length + clients.length,
    })
  } catch (error) {
    console.error('Search error:', error)
    return NextResponse.json(
      { error: 'Search failed' },
      { status: 500 }
    )
  }
}
